# Voice Agent

**A real-time voice assistant in the browser: you talk, it answers out loud, and you can cut in at any moment.**

You tap the orb and speak. Voice Agent turns your speech into text, streams a reply from an OpenAI model, and starts speaking the first sentence while the rest of the answer is still being written. If you talk over it, it stops at once and listens to you instead, like a phone call rather than a walkie-talkie.

It is a single Next.js app: a minimal frontend plus API routes that keep the OpenAI key on the server. It uses streamed replies, sentence-level text-to-speech, an ordered audio queue and barge-in based on mic level.

---

## Key features

| Feature | What it does |
| --- | --- |
| **Talk naturally** | Speech recognition runs continuously in the browser, and your words appear live as you speak. |
| **Fast first words** | The reply streams in and is cut into sentences as each one finishes, so speech starts before the full answer is ready. |
| **Barge-in** | The mic level is watched while the agent speaks. Talk over it and playback stops, the reply stream is cancelled and the queue is cleared. |
| **Ordered playback** | Each sentence's audio is fetched in parallel but played in the order it was written. |
| **Reactive orb** | The orb glows with your voice, shows a ring while the mic is on, spins while thinking and pulses while speaking. |
| **Live transcript** | Streaming replies with a cursor, your interim words in grey, and an "interrupted" marker when you cut in. |
| **Type instead** | Send a message from the text box without using the mic; the reply is still spoken. |
| **Clear errors** | Blocked or missing mics, non-localhost origins, unsupported browsers and speech service failures are explained on screen. |
| **Light and dark** | Stone and lime theme, dark by default, with a one-click toggle. |
| **Key stays server-side** | The browser only sends text. The OpenAI key, models and prompt live in server-side API routes. |
| **Access code** | Set `ACCESS_CODE` and visitors must enter it before the agent will answer, so strangers can’t spend your credits. |

---

## Tech stack

**Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui on Base UI, lucide icons, next-themes

**Backend:** Next.js route handlers (Node.js runtime) that stream OpenAI responses straight through

**Browser APIs:**
- **Web Speech API** (`SpeechRecognition`): speech to text
- **Web Audio API** (`AnalyserNode`): mic level for barge-in and the orb
- **Media Capture** (`getUserMedia`): mic with echo cancellation and noise suppression

**AI:**
- **OpenAI Responses API**: `gpt-5.6-luna`, streamed
- **OpenAI Text-to-Speech**: `gpt-4o-mini-tts`, voice `coral`

---

## Architecture

```mermaid
flowchart LR
    U[User] -- voice --> SR[Web Speech API]
    SR --> C[Next.js client<br/>VoiceAgent]
    C -- "/api/*" --> S[Next.js API routes<br/>app/api]
    S --> LLM[OpenAI<br/>Responses API]
    S --> TTS[OpenAI<br/>Text-to-Speech]
    C -- audio queue --> SP[Speaker]
    MIC[Mic level] -- barge-in --> C
```

### 1. One turn of conversation

```
You speak  ->  SpeechRecognition (interim words shown live)
                    |
               final transcript
                    |
   POST /api/llm-stream  ->  OpenAI Responses API (server-sent events)
                    |
   text deltas  ->  transcript updates as they arrive
                    |
   sentence complete (. ! ? followed by a space)
                    |
   POST /api/speak  ->  OpenAI TTS  ->  audio clip
                    |
   ordered queue  ->  play, one sentence after another
```

### 2. Barge-in

1. While the agent's audio is playing, the mic level (RMS) is checked on every animation frame.
2. If it stays above `0.1` for 5 frames in a row, the agent is interrupted.
3. Interrupting bumps a session counter, aborts the reply stream, stops the current clip and clears the queue. Any late audio from the old turn is dropped.
4. Your words are then picked up by speech recognition as the next turn.

### 3. Agent states

| State | Label | Orb |
| --- | --- | --- |
| `idle` | Tap to talk | Dimmed, slow breathing |
| `starting` | Allow the microphone | Waiting for the browser's mic prompt |
| `listening` | Listening | Green ring, glows with your voice |
| `thinking` | Thinking | Spinning ring |
| `speaking` | Speaking | Pulsing |

---

## Project structure

```
Voice-Agent/
├── client/                      # Next.js frontend
│   ├── app/
│   │   ├── api/                 # Server-side routes: llm-stream, llm, speak, access
│   │   ├── layout.tsx           # Fonts, theme provider
│   │   ├── page.tsx             # Renders the app
│   │   └── globals.css          # Theme tokens and orb animations
│   ├── components/
│   │   ├── home.tsx             # Access gate wrapped around the app
│   │   ├── access-gate.tsx      # Code prompt shown when ACCESS_CODE is set
│   │   ├── voice-agent-app.tsx  # Page layout: header, orb, transcript, composer
│   │   ├── orb.tsx              # The reactive orb (start/stop button)
│   │   ├── transcript.tsx       # Messages, interim speech, interrupted marker
│   │   ├── composer.tsx         # Mic toggle, text input, send/stop
│   │   └── ui/                  # shadcn/ui button, theme toggle
│   ├── hooks/
│   │   └── use-voice-agent.ts   # React hook around VoiceAgent
│   ├── lib/
│   │   ├── voice-agent.ts       # Voice loop: recognition, queue, playback, barge-in
│   │   ├── api.ts               # Streams the LLM reply, fetches speech, sends the access code
│   │   └── server/openai.ts     # Server only: OpenAI calls, access check, input limits
│   └── .env.example             # Environment variables
│
└── package.json                 # Shortcuts that run the scripts in client/
```

The voice loop lives in a plain TypeScript class (`VoiceAgent`) with no React in it. The hook only passes its status, messages and errors into React state, and the orb reads the mic level directly every frame without re-rendering.

---

## API overview

The `POST` endpoints take a JSON body of `{ "text": "..." }` (up to 4,000 characters). When `ACCESS_CODE` is set, every request must send it in the `x-access-code` header, or it gets `401`.

| Endpoint | What it does |
| --- | --- |
| `GET /api/access` | Says whether a code is required and whether the one sent is right |
| `/api/llm-stream` | Streams the LLM reply as server-sent events (used by the voice loop) |
| `/api/llm` | Returns the whole LLM reply in one response |
| `/api/speak` | Returns the spoken audio (`audio/mpeg`) for `text` |

---

## Running it locally

### Prerequisites

- Node.js 20.9 or later
- An OpenAI API key
- Chrome or Edge (for speech recognition), and a microphone

### 1. Configure

```bash
cd client
cp .env.example .env.local  # then set OPENAI_API_KEY; leave ACCESS_CODE empty locally
```

### 2. Install and run

```bash
npm install
npm run dev                 # http://localhost:3000
```

Open **http://localhost:3000**, tap the orb and allow microphone access.

The root `package.json` has the same scripts (`npm install`, `npm run dev`, `npm run build`, `npm start`), so you can also run them from the project root.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | yes | Used by the API routes for the LLM and text-to-speech |
| `ACCESS_CODE` | no (yes in production) | When set, visitors must enter this code before the agent answers |

Locally they go in `client/.env.local`. In production, set them in your host's dashboard.

### Tuning

| Setting | Where | Default |
| --- | --- | --- |
| `LLM_MODEL` | `client/lib/server/openai.ts` | `gpt-5.6-luna` |
| `TTS_MODEL` | `client/lib/server/openai.ts` | `gpt-4o-mini-tts` |
| `TTS_VOICE` and tone | `client/lib/server/openai.ts`, `client/app/api/speak/route.ts` | `coral`, cheerful and warm |
| `BARGE_IN.rmsThreshold` | `client/lib/voice-agent.ts` | `0.1` (lower means more sensitive) |
| `BARGE_IN.consecutiveFrames` | `client/lib/voice-agent.ts` | `5` |

---

## Deployment (Hostinger)

The whole app is one Next.js project, so it is deployed as **one Node.js app**.

1. In hPanel, turn on **SSL** for the domain. Browsers only allow the microphone on `https`.
2. Add a **Node.js app** and import this GitHub repo (branch `main`). If the repo doesn't appear, give the Hostinger GitHub app access to it under GitHub → Settings → Applications.
3. Use these build settings:

| Setting | Value |
| --- | --- |
| Framework preset | Next.js |
| Root directory | `./client` |
| Node version | 22.x |
| Package manager | npm |
| Build command | `npm run build` (runs `next build --webpack`) |
| Output directory | `.next` |

4. Add the environment variables `OPENAI_API_KEY` and `ACCESS_CODE`.
5. Deploy, then open the site and enter the access code.

Also set a monthly spending limit in your OpenAI dashboard as a second safeguard.

The build uses Webpack rather than Turbopack, which some shared servers can't run. API responses send `X-Accel-Buffering: no` so a proxy in front of the app streams the reply instead of holding it back.

---

## Troubleshooting

If something goes wrong, a red message appears under the orb saying why.

| Problem | Fix |
| --- | --- |
| Nothing happens when you tap the orb | Refresh, then look for the microphone prompt or icon at the left of the address bar and click **Allow** |
| "The microphone only works on localhost or https" | Open `http://localhost:3000` locally, or turn on SSL for your domain in production |
| "Microphone access was blocked" | Click the icon at the left of the address bar, allow the microphone, then reload |
| "Brave blocks speech recognition" | Use Chrome or Edge. Typing still works in any browser |
| "Couldn't reach its service" | Chrome and Edge send speech to their cloud for recognition, so check your internet connection |
| "Missing OPENAI_API_KEY on the server" | Add `OPENAI_API_KEY` to `client/.env.local` locally, or to the host's environment variables, then restart |
| The access code screen keeps coming back | The code doesn't match `ACCESS_CODE` on the server; check for spaces or a recent change |
| `next: command not found` when deploying | The root directory must be `./client`, so the host installs the client's packages |

Typing a message is a quick check: if you hear a reply, the API side works and only the mic needs attention.

---

## Security notes

- `.env.local` is in `client/.gitignore`. Never commit it.
- The OpenAI key is only read in server-side route handlers (`lib/server/openai.ts` is marked `server-only`), so it never reaches the browser.
- The browser only sends text, capped at 4,000 characters. Models and prompts are fixed on the server, so the endpoints can't be used to call other OpenAI models.
- With `ACCESS_CODE` set, every API route checks the code with a constant-time comparison. Without it, anyone who finds the URL can use your key, so always set it in production.

---

## Engineering highlights

- **Low time to first word**: the reply is spoken sentence by sentence while it streams, instead of waiting for the full answer.
- **Order-safe audio queue**: speech for each sentence is requested at once, but the queue holds promises in sentence order, so a fast clip never jumps ahead.
- **Clean interruption**: a session counter makes every async step (stream, speech fetch, playback) drop its work once you cut in, and an `AbortController` cancels the network requests.
- **Sentence splitting that survives streaming**: a sentence only ends at `.`, `!` or `?` followed by whitespace, so `3.5` or a half-streamed `e.g` is never cut early.
- **Framework-free core**: the voice loop is a plain class, and React only renders its state. The orb animates from the mic level every frame without React re-renders.
- **Fails loudly, not silently**: every mic and speech recognition failure maps to a plain-language message in the UI.

---

## Author

**Fazil Shafi Bhat**: [github.com/fazilshafibhat](https://github.com/fazilshafibhat)
