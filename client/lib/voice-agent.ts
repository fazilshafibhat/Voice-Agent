import { AccessDeniedError, fetchSpeech, streamReply } from "@/lib/api";

export type AgentStatus = "idle" | "starting" | "listening" | "thinking" | "speaking";

export type Message = {
  id: number;
  role: "user" | "agent";
  text: string;
  state: "streaming" | "done" | "interrupted" | "error";
};

type Events = {
  onStatus: (status: AgentStatus) => void;
  onActive: (active: boolean) => void;
  onMessages: (messages: Message[]) => void;
  onInterim: (text: string) => void;
  onError: (message: string | null) => void;
  onAccessDenied: () => void;
};

const BARGE_IN = {
  rmsThreshold: 0.1, // lower means more sensitive
  consecutiveFrames: 5,
};

// The Web Speech API isn't in TypeScript's DOM types, so describe what we use.
type RecognitionResultList = ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { resultIndex: number; results: RecognitionResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
};
type RecognitionCtor = new () => Recognition;

function getRecognitionCtor(): RecognitionCtor | undefined {
  const w = window as unknown as Record<string, RecognitionCtor | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** A tenth of a second of silence, used to unlock audio during a tap. */
function silentWavUrl() {
  const samples = 800; // 0.1 s at 8 kHz, 8-bit mono
  const buffer = new ArrayBuffer(44 + samples);
  const view = new DataView(buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, 8000, true); // sample rate
  view.setUint32(28, 8000, true); // byte rate
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // bits per sample
  text(36, "data");
  view.setUint32(40, samples, true);
  new Uint8Array(buffer, 44).fill(128); // 8-bit silence
  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

export function isSpeechSupported() {
  return typeof window !== "undefined" && Boolean(getRecognitionCtor());
}

/**
 * The voice loop, outside React: speech recognition, the streamed LLM reply cut
 * into sentences, an ordered text-to-speech queue, and barge-in on mic level.
 */
export class VoiceAgent {
  /** Current mic level (RMS, 0..1), read every frame by the orb. */
  level = 0;

  private status: AgentStatus = "idle";
  private active = false;
  private starting = false;
  private messages: Message[] = [];
  private nextId = 0;
  private agentMessageId = -1;

  // Bumped on every interrupt; async work from an older session is dropped.
  private session = 0;
  private streaming = false;
  private playing = false;
  // Speech is fetched in parallel but played in the order the sentences arrived.
  private queue: Promise<Blob | null>[] = [];
  private current: { audio: HTMLAudioElement; done: () => void } | null = null;
  // One reusable element, unlocked by a tap so phones allow later playback.
  private player: HTMLAudioElement | null = null;
  private abort: AbortController | null = null;

  private recognition: Recognition | null = null;
  private stream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private raf = 0;

  constructor(private events: Events) {}

  async start() {
    this.unlockAudio();
    if (this.active || this.starting) return;
    this.events.onError(null);

    if (!window.isSecureContext || !navigator.mediaDevices) {
      this.events.onError(
        `The microphone only works on http://localhost or https. Open http://localhost:${location.port || 3000} instead of ${location.host}.`,
      );
      return;
    }

    const Ctor = getRecognitionCtor();
    if ("brave" in navigator) {
      this.events.onError("Brave blocks speech recognition. Use Chrome or Edge, or type below.");
      return;
    }
    if (!Ctor) {
      this.events.onError("Speech recognition isn't supported here. Use Chrome or Edge, or type below.");
      return;
    }

    this.starting = true;
    this.setStatus("starting");
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      this.events.onError(
        name === "NotFoundError"
          ? "No microphone found. Plug one in and try again."
          : name === "NotReadableError"
            ? "Your microphone is in use by another app. Close it and try again."
            : "Microphone access was blocked. Click the icon at the left of the address bar, allow the microphone, then reload.",
      );
      return;
    } finally {
      this.starting = false;
      this.settle();
    }

    this.startMicMonitor(this.stream);

    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || "en-US";

    recognition.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        const transcript = result[0].transcript;
        if (result.isFinal) {
          this.events.onInterim("");
          void this.send(transcript);
        } else {
          interim += transcript;
        }
      }
      if (interim) this.events.onInterim(interim);
    };

    recognition.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      console.warn("Speech recognition error:", e.error);
      const messages: Record<string, string> = {
        "not-allowed": "Microphone access was blocked. Allow it in the address bar, then reload.",
        "service-not-allowed": "This browser won't run speech recognition. Use Chrome or Edge.",
        network: "Speech recognition couldn't reach its service. Check your internet connection (Chrome and Edge send audio to their cloud).",
        "audio-capture": "No microphone found. Plug one in and try again.",
        "language-not-supported": `Speech recognition doesn't support "${recognition.lang}".`,
      };
      this.events.onError(messages[e.error] ?? `Speech recognition stopped (${e.error}).`);
      this.stop();
    };

    // Chrome ends continuous recognition after a stretch of silence; resume it.
    recognition.onend = () => {
      if (!this.active) return;
      try {
        recognition.start();
      } catch {
        // Already started.
      }
    };

    this.recognition = recognition;
    this.active = true;
    this.events.onActive(true);
    recognition.start();
    this.settle();
  }

  stop() {
    if (!this.active && !this.stream) return;
    this.active = false;
    this.events.onActive(false);
    this.events.onInterim("");
    this.interrupt();

    if (this.recognition) {
      this.recognition.onend = null;
      this.recognition.abort();
      this.recognition = null;
    }
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    void this.audioContext?.close();
    this.audioContext = null;
    this.level = 0;
    this.settle();
  }

  /** Sends one user turn (spoken or typed) and speaks the reply. */
  async send(rawText: string) {
    this.unlockAudio();
    const text = rawText.trim();
    if (!text) return;

    this.interrupt();
    const session = this.session;
    const controller = new AbortController();
    this.abort = controller;

    this.addMessage({ role: "user", text, state: "done" });
    this.agentMessageId = this.addMessage({ role: "agent", text: "", state: "streaming" });
    const messageId = this.agentMessageId;

    this.streaming = true;
    this.setStatus("thinking");

    try {
      for await (const event of streamReply(text, controller.signal)) {
        if (session !== this.session) return;
        if (event.type === "text") {
          this.updateMessage(messageId, { text: event.text });
        } else {
          this.enqueueSpeech(event.sentence, controller.signal);
        }
      }
      if (session === this.session) this.updateMessage(messageId, { state: "done" });
    } catch (err) {
      if (session !== this.session || controller.signal.aborted) return;
      if (err instanceof AccessDeniedError) {
        this.updateMessage(messageId, { state: "error", text: "Enter the access code to continue." });
        this.stop();
        this.events.onAccessDenied();
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      this.updateMessage(messageId, { state: "error", text: "Something went wrong." });
      this.events.onError(message);
    } finally {
      if (session === this.session) {
        this.streaming = false;
        this.settle();
      }
    }
  }

  /** Stops the reply in progress: the stream, queued speech and current audio. */
  interrupt() {
    const wasBusy = this.streaming || this.queue.length > 0 || this.current !== null;
    this.session += 1;

    this.abort?.abort();
    this.abort = null;
    this.queue = [];
    if (this.current) {
      this.current.audio.pause();
      this.current.done();
    }
    if (wasBusy && this.agentMessageId >= 0) {
      this.updateMessage(this.agentMessageId, { state: "interrupted" });
    }

    this.streaming = false;
    this.settle();
  }

  clear() {
    this.interrupt();
    this.messages = [];
    this.agentMessageId = -1;
    this.events.onMessages([]);
    this.events.onError(null);
  }

  private enqueueSpeech(sentence: string, signal: AbortSignal) {
    this.queue.push(
      fetchSpeech(sentence, signal).catch((err) => {
        if (!signal.aborted) console.error(err);
        return null;
      }),
    );
    void this.drain();
  }

  private async drain() {
    if (this.playing) return;
    this.playing = true;
    const session = this.session;

    try {
      while (this.queue.length > 0 && session === this.session) {
        const blob = await this.queue[0];
        if (session !== this.session) break;
        this.queue.shift();
        if (!blob) continue;
        this.setStatus("speaking");
        await this.play(blob);
      }
    } finally {
      this.playing = false;
      // Speech queued by a newer turn while this loop was winding down.
      if (this.queue.length > 0) void this.drain();
      else this.settle();
    }
  }

  /**
   * Phones only let a page play sound that starts from a tap, and each reply's
   * audio arrives after the tap is over. So one audio element is started (with
   * a moment of silence) during the tap, and every clip reuses it. Call this
   * synchronously from a click or submit handler.
   */
  unlockAudio() {
    if (this.player) return;
    const player = new Audio();
    player.preload = "auto";
    player.src = silentWavUrl();
    player.play().catch((err) => {
      // Not inside a gesture: forget it so the next tap tries again. An
      // AbortError only means a real clip replaced the silence, which is fine.
      if (err instanceof DOMException && err.name === "NotAllowedError" && this.player === player) {
        this.player = null;
      }
    });
    this.player = player;
  }

  private play(blob: Blob) {
    return new Promise<void>((resolve) => {
      const audio = this.player ?? new Audio();
      this.player = audio;
      const url = URL.createObjectURL(blob);
      const done = () => {
        audio.onended = null;
        audio.onerror = null;
        URL.revokeObjectURL(url);
        if (this.current?.audio === audio) this.current = null;
        resolve();
      };
      this.current = { audio, done };
      audio.onended = done;
      audio.onerror = done;
      audio.src = url;
      audio.play().catch((err) => {
        if (err instanceof DOMException && err.name === "NotAllowedError") {
          this.player = null;
          this.events.onError("Your browser blocked the sound. Tap the orb or send button again to allow it.");
        }
        done();
      });
    });
  }

  private startMicMonitor(stream: MediaStream) {
    const audioContext = new AudioContext();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.3;
    audioContext.createMediaStreamSource(stream).connect(analyser);
    void audioContext.resume();
    this.audioContext = audioContext;

    const samples = new Uint8Array(analyser.fftSize);
    let loudFrames = 0;

    const tick = () => {
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (let i = 0; i < samples.length; i++) {
        const v = (samples[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / samples.length);
      this.level = rms;

      // Barge-in: only while the agent's audio is actually playing.
      if (this.current && rms >= BARGE_IN.rmsThreshold) {
        loudFrames += 1;
        if (loudFrames >= BARGE_IN.consecutiveFrames) {
          this.interrupt();
          loudFrames = 0;
        }
      } else {
        loudFrames = 0;
      }

      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private settle() {
    if (this.starting || this.streaming || this.playing || this.queue.length > 0) return;
    this.setStatus(this.active ? "listening" : "idle");
  }

  private setStatus(status: AgentStatus) {
    if (status === this.status) return;
    this.status = status;
    this.events.onStatus(status);
  }

  private addMessage(message: Omit<Message, "id">) {
    const id = this.nextId++;
    this.messages = [...this.messages, { ...message, id }];
    this.events.onMessages(this.messages);
    return id;
  }

  private updateMessage(id: number, patch: Partial<Message>) {
    this.messages = this.messages.map((m) => (m.id === id ? { ...m, ...patch } : m));
    this.events.onMessages(this.messages);
  }
}
