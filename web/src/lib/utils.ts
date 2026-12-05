import clsx, { type ClassValue } from "clsx";

export const cn = (...v: ClassValue[]) => clsx(v);

export const uid = (p = "id") => `${p}_${Math.random().toString(36).slice(2, 9)}`;

export const OWNER = { name: "Jasvinder Singh", first: "Jasvinder", company: "Ravan AI" };

// ── Time ─────────────────────────────────────────────────────────────────────
// Sia works in ONE timezone, India (IST, UTC+05:30, no daylight saving), on the server AND in every
// browser. Nothing below may depend on the machine's own timezone (Vercel runs in UTC), or the same
// instant would read differently in a toast, a calendar, a call prompt and a chat.
export const TZ = "Asia/Kolkata";
const IST_MS = 330 * 60_000;

export interface IstParts { y: number; m: number; d: number; h: number; min: number; dow: number }
/** Calendar fields of an instant as seen in IST (m is 0-based, dow 0 = Sunday). */
export function istParts(d: Date | string | number): IstParts {
  const x = new Date(+new Date(d) + IST_MS);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate(), h: x.getUTCHours(), min: x.getUTCMinutes(), dow: x.getUTCDay() };
}

/** The instant for hh:mm IST on the day dayOffset days from today (IST). dayOffset 0 = today. */
export function at(dayOffset: number, hh: number, mm = 0): string {
  const p = istParts(Date.now());
  return new Date(Date.UTC(p.y, p.m, p.d + dayOffset, hh, mm) - IST_MS).toISOString();
}

/** hh:mm IST on the same IST day as `base` (default today). */
export function atOn(base: Date | string | number, hh: number, mm = 0): string {
  const p = istParts(base);
  return new Date(Date.UTC(p.y, p.m, p.d, hh, mm) - IST_MS).toISOString();
}

export function minutesAgo(m: number): string {
  return new Date(Date.now() - m * 60_000).toISOString();
}

export function isSameDay(a: Date, b: Date) {
  const x = istParts(a), y = istParts(b);
  return x.y === y.y && x.m === y.m && x.d === y.d;
}

export function isToday(iso: string) {
  return isSameDay(new Date(iso), new Date());
}

/** Midnight IST of the day containing d. */
export function startOfDay(d: Date) {
  const p = istParts(d);
  return new Date(Date.UTC(p.y, p.m, p.d) - IST_MS);
}

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const diff = Math.round((+startOfDay(d) - +startOfDay(new Date())) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return d.toLocaleDateString("en-IN", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
}

export function time(iso: string) {
  return new Date(iso).toLocaleTimeString("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
}

export function when(iso: string) {
  return `${dayLabel(iso)}, ${time(iso)}`;
}

/** "Saturday, 5 December 2026" in IST. */
export function longDate(d: Date | string | number = new Date()) {
  return new Date(d).toLocaleDateString("en-IN", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** "YYYY-MM-DD HH:MM" in IST: the format the voice agents are told to speak and return. */
export function istStamp(d: Date | string | number) {
  const p = istParts(d);
  const z = (n: number) => String(n).padStart(2, "0");
  return `${p.y}-${z(p.m + 1)}-${z(p.d)} ${z(p.h)}:${z(p.min)}`;
}

export function ago(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 0) return when(iso);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return dayLabel(iso);
}

export function duration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function greeting() {
  const h = istParts(Date.now()).h;
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
