import { connection } from "next/server";
import { engine } from "@/server/engine";
import { forbidden, sameOrigin } from "@/server/guard";

export async function GET(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  await connection(); // always live data, never prerendered
  return Response.json(engine().snapshot(), { headers: { "Cache-Control": "no-store" } });
}
