import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

export const LLM_MODEL = "gpt-5.6-luna";
export const TTS_MODEL = "gpt-4o-mini-tts";
export const TTS_VOICE = "coral";

/** Longest text a single request may send, to cap cost per call. */
const MAX_TEXT_LENGTH = 4000;

export function streamingPrompt(userText: string) {
  return `You are a part of Speech To Text and Text To Speech Pipeline.
      Always make sure while streaming to answer in sentences so that it is easier for me to convert them to Speech as soon as a sentence completes.
      User Query:
      ${userText}
      `;
}

export function openai(endpoint: string, body: unknown) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("Missing OPENAI_API_KEY on the server.");

  return fetch(`https://api.openai.com/v1/${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });
}

function sameSecret(a: string, b: string) {
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(a), hash(b));
}

/** True when no ACCESS_CODE is set, or the request carries the right one. */
export function hasAccess(req: Request) {
  const code = process.env.ACCESS_CODE;
  if (!code) return true;
  return sameSecret(req.headers.get("x-access-code") ?? "", code);
}

export function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

/**
 * Checks access and reads `{ text }` from the body. Returns the text, or a
 * Response to send back as-is when the request is refused.
 */
export async function readText(req: Request): Promise<string | Response> {
  if (!hasAccess(req)) return json({ error: "Access code required" }, 401);

  let body: { text?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return json({ error: "text is required" }, 400);
  if (text.length > MAX_TEXT_LENGTH) {
    return json({ error: `text is longer than ${MAX_TEXT_LENGTH} characters` }, 413);
  }
  return text;
}

/** Passes OpenAI's response (status, content type, body stream) to the browser. */
export function forward(upstream: Response) {
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
      "Cache-Control": "no-cache, no-transform",
      // Stop proxies in front of the app (nginx, LiteSpeed) from buffering the stream.
      "X-Accel-Buffering": "no",
    },
  });
}
