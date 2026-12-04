import { connection } from "next/server";
import { engine } from "@/server/engine";

export async function GET() {
  await connection(); // always live data, never prerendered
  return Response.json(engine().snapshot(), { headers: { "Cache-Control": "no-store" } });
}
