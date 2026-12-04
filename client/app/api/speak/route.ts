import { forward, openai, readText, TTS_MODEL, TTS_VOICE } from "@/lib/server/openai";

/** Returns the spoken audio for `text`. */
export async function POST(req: Request) {
  const text = await readText(req);
  if (text instanceof Response) return text;

  const upstream = await openai("audio/speech", {
    model: TTS_MODEL,
    voice: TTS_VOICE,
    input: text,
    instructions: "Speak in a cheerful, warm and natural tone.",
  });
  return forward(upstream);
}
