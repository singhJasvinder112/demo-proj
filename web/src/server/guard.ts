// One place for "is this request from our own pages?". Sia has no login yet, so every endpoint that
// reads private data, spends money (OpenAI / Agni) or acts (WhatsApp, calls) must at least refuse
// requests that don't come from this site's own browser pages (curl, other websites, scripts).
// This is NOT a substitute for real auth on a public deployment.

export function sameOrigin(req: Request): boolean {
  const host = req.headers.get("host");
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false; // e.g. "Origin: null"
    }
  }
  // same-origin GETs (fetch, EventSource) carry no Origin but do carry Sec-Fetch-Site; curl carries neither
  return req.headers.get("sec-fetch-site") === "same-origin";
}

export const forbidden = () => Response.json({ error: "forbidden" }, { status: 403 });

/** Parses a JSON body defensively: never throws, always an object. */
export async function jsonBody(req: Request, maxBytes = 64_000): Promise<Record<string, unknown> | null> {
  try {
    const raw = await req.text();
    if (raw.length > maxBytes) return null;
    const v = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
