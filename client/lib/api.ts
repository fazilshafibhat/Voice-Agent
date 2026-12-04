const ACCESS_CODE_KEY = "voice-agent-access-code";

export function getAccessCode() {
  try {
    return localStorage.getItem(ACCESS_CODE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setAccessCode(code: string) {
  try {
    if (code) localStorage.setItem(ACCESS_CODE_KEY, code);
    else localStorage.removeItem(ACCESS_CODE_KEY);
  } catch {
    // Storage unavailable (private mode): the code lasts until reload.
  }
}

/** Thrown when the server wants an access code and the stored one is missing or wrong. */
export class AccessDeniedError extends Error {
  constructor() {
    super("Access code required");
    this.name = "AccessDeniedError";
  }
}

/** Asks the server whether a code is needed, and whether `code` is right. */
export async function checkAccess(code = getAccessCode()) {
  const response = await fetch("/api/access", { headers: { "x-access-code": code } });
  if (!response.ok) throw new Error(`Access check failed (${response.status})`);
  return (await response.json()) as { required: boolean; ok: boolean };
}

function headers() {
  return { "Content-Type": "application/json", "x-access-code": getAccessCode() };
}

export type ReplyEvent =
  | { type: "text"; text: string }
  | { type: "sentence"; sentence: string };

// A sentence ends at . ! or ? followed by whitespace, so "3.5" or a
// half-streamed "e.g" is not cut early. The tail is flushed at the end.
const SENTENCE_END = /[.!?]["')\]]?(?=\s)/;

function takeSentences(text: string) {
  const sentences: string[] = [];
  let rest = text;
  let match: RegExpExecArray | null;
  while ((match = SENTENCE_END.exec(rest))) {
    const end = match.index + match[0].length;
    const sentence = rest.slice(0, end).trim();
    rest = rest.slice(end);
    if (sentence) sentences.push(sentence);
  }
  return { sentences, rest };
}

/** Streams the LLM reply: the growing text, plus each sentence once it completes. */
export async function* streamReply(
  userText: string,
  signal?: AbortSignal,
): AsyncGenerator<ReplyEvent> {
  const response = await fetch("/api/llm-stream", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ text: userText }),
    signal,
  });

  if (response.status === 401) throw new AccessDeniedError();
  if (!response.ok || !response.body) {
    throw new Error(`LLM request failed (${response.status}): ${await response.text()}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";
  let pending = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";

    for (const event of events) {
      const payload = event
        .split("\n")
        .filter((line) => line.startsWith("data: "))
        .map((line) => line.slice(6))
        .join("\n");

      if (!payload || payload === "[DONE]") continue;

      const parsed = JSON.parse(payload);
      if (parsed.type === "response.output_text.delta") {
        fullText += parsed.delta;
        pending += parsed.delta;
        yield { type: "text", text: fullText };

        const { sentences, rest } = takeSentences(pending);
        pending = rest;
        for (const sentence of sentences) yield { type: "sentence", sentence };
      } else if (parsed.type === "error" || parsed.type === "response.failed") {
        throw new Error(parsed.message ?? parsed.response?.error?.message ?? "LLM stream failed");
      }
    }
  }

  const leftover = pending.trim();
  if (leftover) yield { type: "sentence", sentence: leftover };
}

/** Fetches the spoken audio for one sentence. */
export async function fetchSpeech(text: string, signal?: AbortSignal): Promise<Blob> {
  const response = await fetch("/api/speak", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ text }),
    signal,
  });
  if (response.status === 401) throw new AccessDeniedError();
  if (!response.ok) {
    throw new Error(`TTS failed (${response.status}): ${await response.text()}`);
  }
  return response.blob();
}
