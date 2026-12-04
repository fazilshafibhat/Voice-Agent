# Voice-Agent

A browser voice agent: you speak, it listens, thinks with an OpenAI model, and talks back. It answers sentence by sentence while the reply is still streaming, and you can interrupt it by speaking (barge-in).

- **`client/`**: a minimal Next.js UI with a reactive orb, a live transcript and a text box.
- **`server.js`**: a small Node proxy that keeps your OpenAI API key out of the browser.

## How it works

```
Mic ──► Web Speech API ──► /api/llm-stream ──► OpenAI Responses API (streaming)
                                │
                     split into sentences
                                │
                                ▼
Speaker ◄── audio queue ◄── /api/speak ──► OpenAI Text-to-Speech
```

- **Speech to text**: the browser's built-in `SpeechRecognition` (Chrome or Edge). Interim words show live in the transcript.
- **LLM**: the reply streams back and is cut into sentences as they finish, so speech starts before the whole answer is ready.
- **Text to speech**: each sentence is fetched as soon as it's ready and played in the order it was written.
- **Barge-in**: the mic level is watched while the agent speaks. If you talk over it, playback stops, the stream is cancelled and the queue is cleared.

## Setup

Requires **Node 21.7+**.

1. Copy `.env.example` to `.env` and add your key:
   ```
   OPENAI_API_KEY=sk-...
   PORT=8081
   ```
2. Install the client once:
   ```
   npm run client:install
   ```
3. Start both, in two terminals:
   ```
   npm run dev          # API proxy on http://localhost:8081
   npm run client:dev   # UI on http://localhost:3000
   ```
4. Open http://localhost:3000 in Chrome or Edge, tap the orb and allow microphone access.

The client forwards `/api/*` to `http://localhost:8081`. If the proxy runs elsewhere, set `API_URL` in `client/.env` (see `client/.env.example`).

## Using it

- **Tap the orb** (or the mic button) to start or stop listening.
- **Talk over the agent** to interrupt it, or press the stop button while it's replying.
- **Type** in the box at the bottom to send a message without speaking.
- **↺** starts a new conversation; the sun/moon toggles light and dark.

The label under the orb shows what the agent is doing:

| Label                    | Meaning                                                        |
| ------------------------ | -------------------------------------------------------------- |
| **Tap to talk**          | The mic is off                                                 |
| **Allow the microphone** | Waiting for you to accept the browser's microphone prompt      |
| **Listening**            | The mic is on (green ring around the orb, glows as you speak)  |
| **Thinking**             | Waiting for the reply (spinning ring)                          |
| **Speaking**             | Playing the reply (the orb pulses)                             |

## Troubleshooting

If something goes wrong, a red message appears under the orb saying why.

| Problem                                         | Fix                                                                                                        |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Nothing happens when you tap the orb            | Refresh, then look for the microphone prompt or icon at the left of the address bar and click **Allow**    |
| "The microphone only works on localhost or https" | Open `http://localhost:3000`, not the `192.168.x.x` network address Next prints                            |
| "Microphone access was blocked"                 | Click the icon at the left of the address bar, allow the microphone, then reload                           |
| "Brave blocks speech recognition"               | Use Chrome or Edge. Typing still works in any browser                                                      |
| "Couldn't reach its service"                    | Chrome and Edge send speech to their cloud for recognition, so check your internet connection              |
| "Missing OPENAI_API_KEY" in the API terminal    | Add `OPENAI_API_KEY=sk-...` to `.env` in the project root                                                  |
| Typed messages get "Something went wrong"       | Make sure `npm run dev` (the API on port 8081) is still running                                            |

Typing a message is a quick check: if you hear a reply, the API side works and only the mic needs attention.

## Project structure

| Path                                | Purpose                                                              |
| ----------------------------------- | -------------------------------------------------------------------- |
| `server.js`                         | API proxy: passes calls to OpenAI with your key                      |
| `client/lib/voice-agent.ts`         | The voice loop: recognition, sentence queue, playback and barge-in   |
| `client/lib/api.ts`                 | Streams the LLM reply and fetches speech                             |
| `client/hooks/use-voice-agent.ts`   | React hook that exposes the agent's status and messages              |
| `client/components/`                | Orb, transcript, composer and the page layout                        |
| `client/app/globals.css`            | Theme (stone and lime, light and dark)                               |

The client uses the same stack as NotePilot: Next.js 16, React 19, Tailwind CSS v4, shadcn/ui on Base UI, lucide icons and next-themes.

## API endpoints

All endpoints take `POST` with a JSON body of `{ "text": "..." }`.

| Endpoint          | What it does                                                         |
| ----------------- | -------------------------------------------------------------------- |
| `/api/llm-stream` | Streams the LLM reply as server-sent events (used by the voice loop) |
| `/api/llm`        | Returns the whole LLM reply in one response                          |
| `/api/speak`      | Returns the spoken audio for `text`                                  |

## Configuration

| Where                       | Setting                      | Default                            |
| --------------------------- | ---------------------------- | ---------------------------------- |
| `.env`                      | `OPENAI_API_KEY`             | required                           |
| `.env`                      | `PORT`                       | `8081`                             |
| `client/.env`               | `API_URL`                    | `http://localhost:8081`            |
| `server.js`                 | `LLM_MODEL`                  | `gpt-5.6-luna`                     |
| `server.js`                 | `TTS_MODEL`                  | `gpt-4o-mini-tts`                  |
| `client/lib/voice-agent.ts` | `BARGE_IN.rmsThreshold`      | `0.1` (lower means more sensitive) |
| `client/lib/voice-agent.ts` | `BARGE_IN.consecutiveFrames` | `5`                                |

## Security notes

- `.env` is listed in `.gitignore`. Never commit it.
- The OpenAI key stays in `server.js`. The browser only talks to the Next app, which forwards `/api/*` to the proxy.
- The browser only sends text. Models and prompts are fixed on the server, so the endpoints can't be used to call other OpenAI models.
- The server has no authentication. Keep it on localhost, or add auth before you put it online.
