import { forward, LLM_MODEL, openai, readText } from "@/lib/server/openai";

/** Returns the whole LLM reply in one response. */
export async function POST(req: Request) {
  const text = await readText(req);
  if (text instanceof Response) return text;

  const upstream = await openai("responses", { model: LLM_MODEL, input: text });
  return forward(upstream);
}
