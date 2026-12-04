import { forward, LLM_MODEL, openai, readText, streamingPrompt } from "@/lib/server/openai";

/** Streams the LLM reply as server-sent events. */
export async function POST(req: Request) {
  const text = await readText(req);
  if (text instanceof Response) return text;

  const upstream = await openai("responses", {
    model: LLM_MODEL,
    input: streamingPrompt(text),
    stream: true,
  });
  return forward(upstream);
}
