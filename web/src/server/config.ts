
/** Normalise an Indian / international phone to E.164. Returns null when it can't be trusted. */
export function toE164(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const d = raw.replace(/[^\d+]/g, "");
  const digits = d.replace(/\D/g, "");
  if (d.startsWith("+")) return digits.length >= 10 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith("0") && /^[6-9]/.test(digits[1])) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits[2])) return `+${digits}`;
  return null;
}

export const samePhone = (a?: string | null, b?: string | null) => {
  const x = toE164(a ?? ""), y = toE164(b ?? "");
  return Boolean(x && y && x === y);
};

const env = (k: string) => (process.env[k] ?? "").trim();

export type Readiness = { ok: boolean; reason?: string };

/**
 * Where real calls / messages are allowed to go.
 *  - SIA_TEST_PHONE set + valid  → everything is redirected to that one number (safe testing).
 *  - SIA_TEST_PHONE set + invalid → nothing real goes out at all.
 *  - SIA_TEST_PHONE empty         → real contacts only (never seeded demo contacts).
 */
export function testPhone(): { set: boolean; e164: string | null } {
  const raw = env("SIA_TEST_PHONE");
  return { set: raw.length > 0, e164: toE164(raw) };
}

export function agniConfig() {
  return {
    base: env("AGNI_BASE_URL").replace(/\/$/, "") || "https://api.ravan.ai",
    key: env("AGNI_API_KEY"),
    agentId: env("AGNI_AGENT_ID"),
    inboundAgentId: env("AGNI_INBOUND_AGENT_ID"),
    webAgentId: env("AGNI_WEB_AGENT_ID"),
    from: toE164(env("AGNI_CALLER_E164")),
  };
}

export function waxConfig() {
  return {
    base: env("WHATSAPPX_BASE_URL").replace(/\/$/, "") || "https://whatsappx.si",
    key: env("WHATSAPPX_API_KEY"),
    channelId: env("WHATSAPPX_CHANNEL_ID"),
  };
}

function guard(): Readiness {
  const t = testPhone();
  if (t.set && !t.e164) return { ok: false, reason: `SIA_TEST_PHONE “${env("SIA_TEST_PHONE")}” is not a valid phone number (use 10 digits, e.g. 98XXXXXXXX)` };
  return { ok: true };
}

export function agniReady(): Readiness {
  const c = agniConfig();
  if (!c.key) return { ok: false, reason: "AGNI_API_KEY missing" };
  if (!c.agentId) return { ok: false, reason: "AGNI_AGENT_ID missing" };
  if (!c.from) return { ok: false, reason: "AGNI_CALLER_E164 missing or invalid" };
  return guard();
}

export function waxReady(): Readiness {
  const c = waxConfig();
  if (!c.key) return { ok: false, reason: "WHATSAPPX_API_KEY missing" };
  return guard();
}

/** Resolve the real number to dial / message for a contact, or explain why not. */
export function routeTo(contact: { phone: string; demo?: boolean }): { to: string | null; redirected: boolean; reason?: string } {
  const t = testPhone();
  if (t.set) return t.e164 ? { to: t.e164, redirected: !samePhone(t.e164, contact.phone) } : { to: null, redirected: false, reason: "SIA_TEST_PHONE invalid" };
  if (contact.demo) return { to: null, redirected: false, reason: "demo contact (set SIA_TEST_PHONE to test with your own number)" };
  const to = toE164(contact.phone);
  return to ? { to, redirected: false } : { to: null, redirected: false, reason: "contact has no valid phone" };
}
