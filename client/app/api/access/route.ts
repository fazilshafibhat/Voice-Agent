import { hasAccess, json } from "@/lib/server/openai";

/** Tells the client whether an access code is needed and whether the one it sent is right. */
export async function GET(req: Request) {
  return json({ required: Boolean(process.env.ACCESS_CODE), ok: hasAccess(req) });
}
