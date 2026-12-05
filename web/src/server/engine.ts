// Sia's brain, running on the server. It owns all state (persisted to
// data/sia.json), runs jobs, places real Agni calls, sends and receives real
// WhatsApp messages via WhatsAppX, and streams every change to open browsers.
// When an integration isn't configured, the same flows run as simulations.

import fs from "node:fs";
import path from "node:path";
import { createStore } from "zustand/vanilla";
import { buildDemo, contacts as seedContacts, defaultSettings } from "@/lib/demo-data";
import type {
  Activity, Approval, Autonomy, Call, CallStatus, Contact, Effect, Integrations, Job, Meeting, Message,
  Settings, Task, TaskStatus, Thread, Toast, TranscriptLine, AskTurn, AskChat,
} from "@/lib/types";
import { at, dayLabel, isToday, istParts, istStamp, longDate, OWNER, time, TZ, uid } from "@/lib/utils";
import { agniConfig, agniReady, routeTo, samePhone, testPhone, toE164, waxReady } from "./config";
import * as agni from "./agni";
import * as wax from "./whatsappx";
import { complete, llmEnabled, llmModel } from "./llm";

export type JobKind = "schedule" | "follow_up" | "reminder";

export interface Data {
  contacts: Contact[];
  threads: Thread[];
  messages: Message[];
  calls: Call[];
  meetings: Meeting[];
  approvals: Approval[];
  tasks: Task[];
  activity: Activity[];
  jobs: Job[];
  settings: Settings;
  scenarioIdx: number;
  lastRoutedContactId?: string; // test mode: whose conversation the test phone stands in for
  chats: AskChat[]; // Ask Sia chat sessions
  seenWa: string[]; // dedupe of inbound WhatsApp message ids
  inboundSince?: string; // inbound calls before this aren't imported
  transcriptsV?: number; // version of the one-time transcript refresh
}

export type Snapshot = Omit<Data, "seenWa" | "lastRoutedContactId" | "inboundSince" | "transcriptsV"> & { integrations: Integrations };
export type Event = { type: "state"; data: Snapshot } | { type: "toast"; toast: Toast } | { type: "reconnect" };

// Vercel's filesystem is read-only except /tmp (and /tmp isn't shared or kept): use a database there for real persistence.
const DATA_DIR = process.env.SIA_DATA_DIR || (process.env.VERCEL ? "/tmp/sia" : path.join(process.cwd(), "data"));
const DATA_FILE = path.join(DATA_DIR, "sia.json");

function sampleAsk(): AskTurn[] {
  const t = (mins: number) => new Date(Date.now() - mins * 60_000).toISOString();
  const rows: [AskTurn["role"], string, number][] = [
    ["user", "Kal ki meetings?", 42],
    ["sia", "Kal ki meetings:\n\n1. **Deep work block**, 9:30–11:30 am (in-person, confirmed)\n2. **Fleet quote review with Amit Verma**, 12:00–12:30 pm (phone call, proposed by Sia)\n\nKoi change karna ho to bolo.", 41],
    ["user", "aaj jassi ke saath kb meet kr sakte ha ?", 30],
    ["sia", "Aaj ke free slots (aapki availability ke hisaab se):\n\n- **3:00 pm – 4:00 pm** (aaj ka next slot)\n\nKal ya kisi aur din bhi rakh sakte hain. Kab rakhun?", 29],
    ["user", "aaj ki meeting book krdo jassi ke saath", 25],
    ["sia", "Jassi ke saath aaj **3:00 pm** ka slot book karne ke liye main unhe call karun ya WhatsApp bhejun? Aap bolo, main confirm karke kar deti hoon.", 24],
    ["user", "kiske saath ha meeting ?", 15],
    ["sia", "Aaj 3:00–4:00 pm **jassi** ke saath meeting hai (in-person, confirmed, Sia ne arrange ki).", 14],
    ["user", "kab ki ye meeting book and kase kri thi via call or whatsapp ?", 10],
    ["sia", "Ye meeting **call** ke zariye book hui thi. Sia ne jassi ko call kiya, unhone 3:00 pm ka slot accept kiya aur meeting confirm ho gayi. Call ka summary aur recording Calls page par hai.", 9],
    ["user", "okay kal ki meet ke liye boldo jassi ko", 4],
    ["sia", "Jassi ko WhatsApp par message bhej diya: \"Jassi ji, kal ki meeting ke liye confirm kar dijiye.\" Unka reply aate hi main yahin bata dungi.", 3],
  ];
  return rows.map(([role, text, m], i) => ({ id: `sample_${i}`, role, text, at: t(m), via: role === "sia" ? "claude" : undefined }));
}

const chatTitle = (turns: AskTurn[]) => {
  const q = turns.find((x) => x.role === "user" && x.text.trim())?.text.trim() ?? "New chat";
  return q.length > 48 ? q.slice(0, 47) + "…" : q;
};

const legacyAsk = (d: Data) => ((d as Data & { ask?: AskTurn[] }).ask ?? []);

function sampleChat(): AskChat {
  const turns = sampleAsk();
  return { id: "chat_sample", title: "Jassi ke saath meeting", updatedAt: turns[turns.length - 1].at ?? new Date().toISOString(), turns };
}

function seed(): Data {
  return {
    contacts: seedContacts.map((c) => ({ ...c, demo: true })),
    ...buildDemo(),
    settings: defaultSettings,
    scenarioIdx: 0,
    chats: [sampleChat()],
    seenWa: [],
  };
}

function load(): Data {
  try {
    // older builds could persist "[object Object]" for structured Agni fields; drop that text on load
    const d = JSON.parse(fs.readFileSync(DATA_FILE, "utf8").replace(/\[object Object\](,? ?)/g, "")) as Data;
    // nothing survives a restart mid-flight: settle running jobs / calls
    return {
      ...seed(),
      ...d,
      settings: { ...defaultSettings, ...d.settings, availability: { ...defaultSettings.availability, ...d.settings?.availability } },
      // seeded demo people must never be dialled for real, even if an old file lacks the flag
      contacts: d.contacts.map((c) => (c.demo === undefined && seedContacts.some((x) => x.id === c.id) ? { ...c, demo: true } : c)),
      seenWa: d.seenWa ?? [],
      chats: d.chats ?? [legacyAsk(d).length ? { id: uid("chat"), title: chatTitle(legacyAsk(d)), updatedAt: new Date().toISOString(), turns: legacyAsk(d) } : sampleChat()],
      jobs: d.jobs.map((j) => (j.status === "running" ? { ...j, status: "done", steps: j.steps.map((x) => ({ ...x, status: "done" })) } : j)),
      calls: d.calls.map((c) =>
        c.status === "completed" || c.status === "no_answer" ? c : c.live && c.sessionId ? c : { ...c, status: "no_answer", outcome: "Interrupted" },
      ),
      threads: d.threads.map((t) => ({ ...t, typing: false })),
    };
  } catch (e) {
    // unreadable state: keep the file aside instead of silently overwriting it with demo data
    if (fs.existsSync(DATA_FILE)) {
      try {
        fs.copyFileSync(DATA_FILE, `${DATA_FILE}.broken-${Date.now()}`);
      } catch {
        /* best effort */
      }
      console.error("[sia] couldn't read saved data, starting from demo data (old file kept as .broken-*)", e instanceof Error ? e.message : e);
    }
    return seed();
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
function createEngine() {
  const store = createStore<Data>()(() => load());
  const get = store.getState;
  const set = (p: Partial<Data> | ((s: Data) => Partial<Data>)) => store.setState(p);

  const listeners = new Set<(e: Event) => void>();
  const wa: { connected: boolean; error?: string } = { connected: false };
  let stopWa: (() => void) | null = null;
  let disposed = false; // set when a newer engine (new code in dev) takes over: this one must stop acting
  const timers: ReturnType<typeof setInterval>[] = [];

  // ---------- persistence + broadcast ----------
  let saveT: ReturnType<typeof setTimeout> | null = null;
  let pushT: ReturnType<typeof setTimeout> | null = null;
  const integrations = (): Integrations => {
    const a = agniReady();
    const w = waxReady();
    const c = agniConfig();
    return {
      agni: { ready: a.ok, reason: a.reason, from: c.from, agentId: c.agentId, web: Boolean(c.webAgentId && c.key) },
      whatsapp: { ready: w.ok, reason: w.reason, connected: wa.connected, error: wa.error },
      testPhone: testPhone(),
      llm: llmEnabled(),
      llmModel: llmEnabled() ? llmModel() : undefined,
    };
  };
  const snapshot = (): Snapshot => {
    const { seenWa: _s, lastRoutedContactId: _l, inboundSince: _i, transcriptsV: _t, ...rest } = get();
    void _t;
    void _s;
    void _l;
    void _i;
    return { ...rest, integrations: integrations() };
  };
  const emit = (e: Event) => listeners.forEach((l) => l(e));
  const schedulePush = () => {
    if (pushT) return;
    pushT = setTimeout(() => {
      pushT = null;
      emit({ type: "state", data: snapshot() });
    }, 80);
  };
  const saveNow = () => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = DATA_FILE + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(get()));
      fs.renameSync(tmp, DATA_FILE);
    } catch (e) {
      console.error("[sia] could not save state", e);
    }
  };
  store.subscribe(() => {
    if (disposed) return;
    schedulePush();
    if (saveT) clearTimeout(saveT);
    saveT = setTimeout(saveNow, 300);
  });


  const toast = (t: Omit<Toast, "id">) => emit({ type: "toast", toast: { ...t, id: uid("toast") } });

  // ---------- helpers ----------
  const contact = (id: string) => get().contacts.find((c) => c.id === id)!;
  const first = (id: string) => contact(id).name.split(" ")[0];
  const isHinglish = (cid: string) => contact(cid).language !== "English";
  const threadFor = (contactId: string): Thread => {
    let t = get().threads.find((x) => x.contactId === contactId);
    if (!t) {
      t = { id: `t_${contactId}`, contactId, summary: "", ownerTookOver: false, unread: 0 };
      set((s) => ({ threads: [t!, ...s.threads] }));
    }
    return t;
  };
  const log = (a: Omit<Activity, "id" | "at">) =>
    set((s) => ({ activity: [{ id: uid("ac"), at: new Date().toISOString(), ...a }, ...s.activity].slice(0, 400) }));
  const pushMsg = (threadId: string, from: Message["from"], text: string, note?: string): string => {
    const id = uid("msg");
    set((s) => ({
      messages: [...s.messages, { id, threadId, from, text, at: new Date().toISOString(), note }],
      threads: s.threads.map((t) => (t.id === threadId ? { ...t, typing: false, unread: from === "contact" ? t.unread + 1 : t.unread } : t)),
    }));
    return id;
  };
  const patchMsg = (id: string, p: Partial<Message>) => set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, ...p } : m)) }));
  const setTyping = (threadId: string, typing: boolean) =>
    set((s) => ({ threads: s.threads.map((t) => (t.id === threadId ? { ...t, typing } : t)) }));
  const setSummary = (contactId: string, summary: string) =>
    set((s) => ({ threads: s.threads.map((t) => (t.contactId === contactId ? { ...t, summary } : t)) }));

  const liveWa = () => get().settings.live && waxReady().ok;

  /** Delivers a text to the contact over real WhatsApp (when live). Updates the message's delivery state. */
  const deliver = async (msgId: string, contactId: string, text: string) => {
    if (disposed || !liveWa()) return;
    const c = contact(contactId);
    const r = routeTo(c);
    if (!r.to) {
      patchMsg(msgId, { delivery: "failed", note: `Not sent on WhatsApp: ${r.reason}` });
      return;
    }
    try {
      await wax.sendText(r.to, r.redirected ? `🧪 [to ${c.name}] ${text}` : text, c.name);
      if (r.redirected) set({ lastRoutedContactId: contactId });
      patchMsg(msgId, { delivery: "sent" });
    } catch (e) {
      patchMsg(msgId, { delivery: "failed", note: "WhatsApp send failed" });
      toast({ title: "WhatsApp send failed", body: e instanceof Error ? e.message.slice(0, 140) : String(e), tone: "info" });
    }
  };

  const siaSays = async (contactId: string, text: string, note?: string, opts: { simulated?: boolean } = {}) => {
    const t = threadFor(contactId);
    setTyping(t.id, true);
    await wait(1400);
    const id = pushMsg(t.id, "sia", text, note);
    if (!opts.simulated) await deliver(id, contactId, text);
  };

  const addTask = (t: Partial<Task> & { title: string }) =>
    set((s) => ({ tasks: [{ id: uid("tk"), status: "todo", source: "owner", priority: "med", assignee: "me", ...t }, ...s.tasks] }));

  const applyEffects = (effects: Effect[] = [], contactId?: string) => {
    for (const e of effects) {
      if (e.type === "meeting_update") {
        set((s) => ({
          meetings: s.meetings.map((m) =>
            m.id === e.meetingId ? { ...m, start: e.start, end: e.end, location: e.location ?? m.location, status: e.status ?? m.status } : m,
          ),
        }));
        log({ kind: "meeting", text: `Moved meeting to ${dayLabel(e.start)}, ${time(e.start)}`, contactId, href: "/meetings" });
      } else if (e.type === "meeting_cancel") {
        set((s) => ({ meetings: s.meetings.map((m) => (m.id === e.meetingId ? { ...m, status: "cancelled" } : m)) }));
      } else if (e.type === "meeting_create") {
        // a new meeting with someone replaces their earlier upcoming one: one live meeting per person
        const cid = e.meeting.contactIds[0];
        const earlier = cid ? get().meetings.filter((m) => m.status !== "cancelled" && m.contactIds.includes(cid) && +new Date(m.end) > Date.now()) : [];
        set((s) => ({
          meetings: [...s.meetings.map((m) => (earlier.some((x) => x.id === m.id) ? { ...m, status: "cancelled" as const } : m)), { ...e.meeting, id: uid("m") }],
        }));
        if (earlier.length) log({ kind: "meeting", text: `Replaced earlier meeting (${earlier.map((m) => `${fmt(m.start)}`).join(", ")})`, contactId, href: "/meetings" });
        log({ kind: "meeting", text: `Booked “${e.meeting.title}” — ${dayLabel(e.meeting.start)}, ${time(e.meeting.start)}`, contactId, href: "/meetings" });
      } else if (e.type === "task_create") {
        addTask({ title: e.title, contactId: e.contactId ?? contactId, due: e.due, source: "sia", assignee: "me" });
      }
    }
  };

  /**
   * Free slots inside the owner's availability (Settings → Availability):
   * working days + time windows, no clash with meetings (plus buffer), and
   * at least minNoticeHours from now. Returns up to `count` slots on different days.
   */
  const freeSlots = (count: number, perDay = 1, fill = true): { start: string; end: string }[] => {
    const av = get().settings.availability;
    const len = Math.max(15, av.meetingMins) * 60_000;
    const buf = Math.max(0, av.bufferMins) * 60_000;
    const earliest = Date.now() + Math.max(0, av.minNoticeHours) * 3600_000;
    const hm = (v: string) => v.split(":").map(Number) as [number, number];
    const out: { start: string; end: string }[] = [];
    for (let d = 0; d < 21 && out.length < count; d++) {
      if (!av.days.includes(istParts(at(d, 12)).dow)) continue;
      let today = 0;
      for (const w of av.windows) {
        if (today >= perDay || out.length >= count) break;
        const [sh, sm] = hm(w.start);
        const [eh, em] = hm(w.end);
        const wEnd = new Date(at(d, eh, em)).getTime();
        for (let t = new Date(at(d, sh, sm)).getTime(); t + len <= wEnd; t += 30 * 60_000) {
          if (t < earliest) continue;
          const clash = get().meetings.some(
            (m) => m.status !== "cancelled" && new Date(m.start).getTime() - buf < t + len && new Date(m.end).getTime() + buf > t,
          );
          if (!clash) {
            out.push({ start: new Date(t).toISOString(), end: new Date(t + len).toISOString() });
            today++;
            break; // at most one slot per time range per day
          }
        }
      }
    }
    while (fill && out.length < count) out.push({ start: at(2 + out.length, 18), end: at(2 + out.length, 19) });
    return out;
  };

  /** Why a time can't be booked for this contact right now (past, or clashes with someone else's meeting). */
  const slotProblem = (iso: string, contactId: string, mins = get().settings.availability.meetingMins): string | null => {
    const t = +new Date(iso);
    if (isNaN(t)) return "not a valid time";
    if (t < Date.now() - 5 * 60_000) return "that time has already passed";
    const clash = get().meetings.find(
      (m) => m.status !== "cancelled" && !m.contactIds.includes(contactId) && +new Date(m.start) < t + mins * 60_000 && +new Date(m.end) > t,
    );
    return clash ? `it clashes with “${clash.title}”` : null;
  };

  const stepJob = (jobId: string, idx: number, status?: Job["status"]) =>
    set((s) => ({
      jobs: s.jobs.map((j) =>
        j.id !== jobId
          ? j
          : { ...j, status: status ?? j.status, steps: j.steps.map((st, i) => ({ ...st, status: i < idx ? "done" : i === idx ? "active" : "pending" })) },
      ),
    }));
  const patchCall = (id: string, p: Partial<Call>) => set((s) => ({ calls: s.calls.map((c) => (c.id === id ? { ...c, ...p } : c)) }));
  // absolute ("Mon, 7 Dec, 3:00 pm"): this text is stored and sent to contacts, so "Tomorrow" would go stale
  const fmt = (iso: string) => `${new Date(iso).toLocaleDateString("en-IN", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" })}, ${time(iso)}`;
  const pushApproval = (a: Omit<Approval, "id" | "status" | "createdAt">) =>
    set((s) => ({ approvals: [{ ...a, id: uid("a"), status: "pending", createdAt: new Date().toISOString() }, ...s.approvals] }));

  // ======================= actions (called from the browser) =======================
  const actions = {
    reset: () => {
      set({ ...seed(), settings: { ...defaultSettings, live: get().settings.live } });
      toast({ title: "Demo data restored", tone: "info" });
    },

    saveChat: (id: string, turns: AskTurn[]) => {
      const clean = (Array.isArray(turns) ? turns : [])
        .filter((x) => x && typeof x.id === "string" && (x.role === "user" || x.role === "sia") && typeof x.text === "string" && x.text.trim())
        .slice(-200)
        .map((x) => ({ id: x.id, role: x.role, text: x.text.slice(0, 8000), at: x.at ?? new Date().toISOString(), via: x.via, voice: x.voice, chip: x.chip }));
      if (typeof id !== "string" || !id) return;
      set((s) => {
        const rest = s.chats.filter((c) => c.id !== id);
        if (!clean.length) return { chats: rest };
        return { chats: [{ id, title: chatTitle(clean), updatedAt: new Date().toISOString(), turns: clean }, ...rest].slice(0, 50) };
      });
    },

    deleteChat: (id: string) => set((s) => ({ chats: s.chats.filter((c) => c.id !== id) })),

    toggleSia: () => {
      const on = !get().settings.siaActive;
      set((s) => ({ settings: { ...s.settings, siaActive: on } }));
      toast({ title: on ? "Sia is back on duty" : "Sia paused", body: on ? "Replies, calls and follow-ups resumed." : "No messages or calls will go out until you resume.", tone: on ? "success" : "info" });
      log({ kind: "system", text: on ? "You resumed Sia" : "You paused Sia (kill switch)" });
    },

    updateSettings: (raw: Partial<Settings>) => {
      // the browser sends arbitrary JSON: keep only known keys, with sane types and ranges
      const p: Partial<Settings> = {};
      const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      const hhmm = (v: unknown) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined);
      const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : undefined);
      if (typeof r.siaActive === "boolean") p.siaActive = r.siaActive;
      if (typeof r.live === "boolean") p.live = r.live;
      for (const k of ["quietStart", "quietEnd", "briefingTime", "digestTime"] as const) {
        const v = hhmm(r[k]);
        if (v) p[k] = v;
      }
      const mc = num(r.maxCallsPerDay, 0, 500);
      if (mc !== undefined) p.maxCallsPerDay = mc;
      if (r.defaultAutonomy === "auto" || r.defaultAutonomy === "draft" || r.defaultAutonomy === "never") p.defaultAutonomy = r.defaultAutonomy;
      if (typeof r.signature === "string") p.signature = r.signature.slice(0, 500);
      if (r.availability && typeof r.availability === "object") {
        const a = r.availability as Record<string, unknown>;
        const cur = get().settings.availability;
        const days = Array.isArray(a.days) ? [...new Set(a.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : cur.days;
        const windows = Array.isArray(a.windows)
          ? a.windows
              .map((w) => ({ start: hhmm((w as { start?: unknown })?.start), end: hhmm((w as { end?: unknown })?.end) }))
              .filter((w): w is { start: string; end: string } => !!w.start && !!w.end && w.start < w.end)
              .slice(0, 6)
          : cur.windows;
        p.availability = {
          days,
          windows,
          meetingMins: num(a.meetingMins, 15, 480) ?? cur.meetingMins,
          bufferMins: num(a.bufferMins, 0, 240) ?? cur.bufferMins,
          minNoticeHours: num(a.minNoticeHours, 0, 720) ?? cur.minNoticeHours,
        };
      }
      set((s) => ({ settings: { ...s.settings, ...p } }));
    },

    setAutonomy: (contactId: string, a: Autonomy) => {
      set((s) => ({ contacts: s.contacts.map((c) => (c.id === contactId ? { ...c, autonomy: a } : c)) }));
      const label = { auto: "Auto-reply", draft: "Draft for approval", never: "Notify only" }[a];
      toast({ title: `${contact(contactId).name}: ${label}`, tone: "info" });
    },

    addContact: (input: Pick<Contact, "name" | "phone"> & Partial<Contact>) => {
      const i = (input && typeof input === "object" ? input : {}) as Partial<Contact>;
      const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
      // only known fields; an id is accepted only in our own format and only if free
      const c = {
        ...(typeof i.id === "string" && /^c_[a-z0-9]{3,12}$/i.test(i.id) && !get().contacts.some((x) => x.id === i.id) ? { id: i.id } : {}),
        name: text(i.name, 80),
        phone: text(i.phone, 30),
        company: text(i.company, 80),
        role: text(i.role, 80),
        ...(["client", "team", "vendor", "investor", "family", "network", "advisor", "prospect"].includes(String(i.relation)) ? { relation: i.relation } : {}),
        ...(i.autonomy === "auto" || i.autonomy === "draft" || i.autonomy === "never" ? { autonomy: i.autonomy } : {}),
      } as Pick<Contact, "name" | "phone"> & Partial<Contact>;
      const phone = toE164(c.phone);
      if (!c.name?.trim() || !phone) {
        toast({ title: "Couldn't add contact", body: "Give a name and a valid phone number (10 digits).", tone: "info" });
        return;
      }
      if (get().contacts.some((x) => samePhone(x.phone, phone))) {
        toast({ title: "Already in contacts", body: phone, tone: "info" });
        return;
      }
      const nc: Contact = {
        id: uid("c"), company: "", role: "", relation: "network", autonomy: get().settings.defaultAutonomy, language: "Hinglish",
        hue: Math.floor(Math.random() * 360), facts: [], ...c, name: c.name.trim(), phone, demo: false,
      };
      set((s) => ({ contacts: [...s.contacts, nc] }));
      log({ kind: "system", text: `Added contact ${nc.name}`, contactId: nc.id });
      toast({ title: `${nc.name} added`, body: phone, tone: "success" });
    },

    updateContact: (id: string, raw: Partial<Contact>) => {
      const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      const p: Partial<Contact> = {};
      for (const k of ["name", "company", "role"] as const) if (typeof r[k] === "string" && (k !== "name" || (r[k] as string).trim())) p[k] = (r[k] as string).trim().slice(0, 80);
      if (r.language === "Hinglish" || r.language === "English" || r.language === "Hindi") p.language = r.language;
      if (r.autonomy === "auto" || r.autonomy === "draft" || r.autonomy === "never") p.autonomy = r.autonomy;
      if (typeof r.phone === "string") p.phone = r.phone.slice(0, 30);
      if (Array.isArray(r.facts)) p.facts = r.facts.filter((x): x is string => typeof x === "string").slice(0, 20).map((x) => x.slice(0, 200));
      const phone = p.phone !== undefined ? toE164(p.phone) : undefined;
      if (p.phone !== undefined && !phone) {
        toast({ title: "Invalid phone number", tone: "info" });
        return;
      }
      set((s) => ({ contacts: s.contacts.map((c) => (c.id === id ? { ...c, ...p, ...(phone ? { phone, demo: false } : {}) } : c)) }));
    },

    deleteContact: (id: string) => {
      const c = get().contacts.find((x) => x.id === id);
      if (!c) return;
      const tids = new Set(get().threads.filter((t) => t.contactId === id).map((t) => t.id));
      set((s) => ({
        contacts: s.contacts.filter((x) => x.id !== id),
        threads: s.threads.filter((t) => t.contactId !== id),
        messages: s.messages.filter((m) => !tids.has(m.threadId)),
        approvals: s.approvals.filter((a) => a.contactId !== id || a.status !== "pending"),
      }));
      toast({ title: `${c.name} removed`, body: "Their chat was removed from Sia (not from WhatsApp).", tone: "info" });
    },

    /** Sia sends a WhatsApp message now because the owner asked her to. Resolves with the delivery result. */
    siaSend: async (contactId: string, text: string): Promise<string> => {
      const c = get().contacts.find((x) => x.id === contactId);
      if (!c) return "ERROR: unknown contact";
      if (!get().settings.siaActive) return "NOT SENT: Sia is paused (kill switch)";
      if (!text.trim()) return "ERROR: empty message";
      await siaSays(contactId, text.trim(), "Sent on your instruction");
      const tid = threadFor(contactId).id;
      const m = [...get().messages].reverse().find((x) => x.threadId === tid && x.from === "sia");
      log({ kind: "whatsapp", text: `Messaged ${c.name} on your instruction`, contactId, href: `/inbox?c=${contactId}` });
      if (!liveWa()) return "SIMULATED: added to the chat in Sia, but real WhatsApp is not connected on this server";
      return m?.delivery === "sent" ? `SENT on WhatsApp${routeTo(c).redirected ? ` (test mode: delivered to the test phone ${testPhone().e164})` : ""}` : `FAILED: ${m?.note ?? "not delivered"}`;
    },

    /** Makes sure a chat exists with this contact (so you can message someone new). */
    openChat: (contactId: string) => {
      if (contact(contactId)) threadFor(contactId);
    },

    markRead: (threadId: string) => set((s) => ({ threads: s.threads.map((t) => (t.id === threadId ? { ...t, unread: 0 } : t)) })),

    toggleTakeover: (threadId: string) => {
      const t = get().threads.find((x) => x.id === threadId);
      if (!t) return;
      set((s) => ({ threads: s.threads.map((x) => (x.id === threadId ? { ...x, ownerTookOver: !x.ownerTookOver } : x)) }));
      toast({
        title: t.ownerTookOver ? "Sia is handling this chat again" : "You took over",
        body: t.ownerTookOver ? undefined : `Sia won't reply to ${contact(t.contactId).name} until you hand it back.`,
        tone: "info",
      });
    },

    sendOwnerMessage: (threadId: string, text: string) => {
      const t = get().threads.find((x) => x.id === threadId);
      if (!t || !text.trim()) return;
      const id = pushMsg(threadId, "owner", text);
      log({ kind: "whatsapp", text: `You messaged ${contact(t.contactId).name}`, contactId: t.contactId, href: `/inbox?c=${t.contactId}` });
      if (liveWa()) {
        void deliver(id, t.contactId, text);
        return;
      }
      setTimeout(() => {
        setTyping(threadId, true);
        setTimeout(() => pushMsg(threadId, "contact", isHinglish(t.contactId) ? "Ji, theek hai 👍" : "Sounds good, thanks!"), 1500);
      }, 1800);
    },

    answerApproval: (id: string, optionId: string | null, customText?: string) => {
      const a = get().approvals.find((x) => x.id === id);
      if (!a || a.status !== "pending") return;
      const opt = a.options.find((o) => o.id === optionId);
      const answer = opt?.label ?? `“${customText}”`;
      set((s) => ({ approvals: s.approvals.map((x) => (x.id === id ? { ...x, status: "answered", answer, answeredAt: new Date().toISOString() } : x)) }));
      log({ kind: "approval", text: `You answered “${a.title}”: ${answer}`, contactId: a.contactId, href: "/approvals" });
      setSummary(a.contactId, `${a.question} → You chose “${answer}”${opt?.reply || customText ? "; Sia confirmed back to them." : "."}`);

      const reply =
        opt?.reply ??
        (customText
          ? isHinglish(a.contactId)
            ? `${first(a.contactId)} ji, ${OWNER.first} ka message: ${customText}`
            : `Hi ${first(a.contactId)}, a note from ${OWNER.first}: ${customText}`
          : undefined);

      set((s) => ({
        jobs: s.jobs.map((j) =>
          j.status === "waiting_owner" && j.contactId === a.contactId ? { ...j, status: "done", steps: j.steps.map((st) => ({ ...st, status: "done" })) } : j,
        ),
      }));

      applyEffects(opt?.effects, a.contactId);
      if (reply) {
        void siaSays(a.contactId, reply, "Sent after your approval").then(() => {
          log({ kind: "whatsapp", text: `Confirmed back to ${contact(a.contactId).name}`, contactId: a.contactId, href: `/inbox?c=${a.contactId}` });
          toast({ title: `Sent to ${contact(a.contactId).name}`, body: reply.slice(0, 90) + (reply.length > 90 ? "…" : ""), tone: "success" });
        });
      } else {
        toast({ title: "Got it", body: "No message sent.", tone: "info" });
      }
    },

    /** Puts a meeting on the calendar (owner's instruction). Refuses clashes; never silently double-books. */
    bookMeeting: (contactId: string, start: string, mins: number, location: string, mode: Meeting["mode"], replace: boolean): string => {
      const c = get().contacts.find((x) => x.id === contactId);
      if (!c) return "ERROR: contact not found";
      const s = +new Date(start);
      if (isNaN(s)) return "ERROR: invalid start time";
      if (s < Date.now() - 5 * 60_000) return `ERROR: ${fmt(start)} IST is in the past`;
      const len = Math.min(8 * 60, Math.max(15, Math.round(mins || get().settings.availability.meetingMins))) * 60_000;
      const end = new Date(s + len).toISOString();
      const live = get().meetings.filter((m) => m.status !== "cancelled" && +new Date(m.end) > Date.now());
      const clash = live.filter((m) => !m.contactIds.includes(contactId) && +new Date(m.start) < s + len && +new Date(m.end) > s);
      if (clash.length) return `CONFLICT: ${clash.map((m) => `"${m.title}" ${fmt(m.start)}–${time(m.end)}`).join("; ")}. Nothing booked. Ask the owner what to do.`;
      const mine = live.filter((m) => m.contactIds.includes(contactId));
      if (mine.length && !replace)
        return `ALREADY SCHEDULED with ${c.name}: ${mine.map((m) => `"${m.title}" ${fmt(m.start)}–${time(m.end)} (${m.status})`).join("; ")}. Nothing booked. If the owner wants to MOVE it, call again with replace_existing=true.`;
      set((st) => ({
        meetings: [
          ...st.meetings.map((m) => (replace && mine.some((x) => x.id === m.id) ? { ...m, status: "cancelled" as const } : m)),
          { id: uid("m"), title: `Meeting with ${c.name}`, contactIds: [contactId], start: new Date(s).toISOString(), end, location: location || "TBD", mode, status: "confirmed" as const, arrangedBy: "owner" as const },
        ],
      }));
      log({ kind: "meeting", text: `Booked meeting with ${c.name} — ${fmt(new Date(s).toISOString())}${mine.length && replace ? " (replaced the earlier one)" : ""}`, contactId, href: "/meetings" });
      return `BOOKED: meeting with ${c.name} on ${fmt(new Date(s).toISOString())} to ${time(end)} IST (${mode}, ${location || "place TBD"}).${mine.length && replace ? ` Cancelled the earlier meeting(s): ${mine.map((m) => fmt(m.start)).join(", ")}.` : ""} The contact has NOT been told yet; use send_whatsapp if the owner wants that.`;
    },

    addTask: (t: Partial<Task> & { title: string }) => addTask(t),
    setTaskStatus: (id: string, st: TaskStatus) => {
      set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, status: st } : t)) }));
      if (st === "done") {
        const t = get().tasks.find((x) => x.id === id);
        if (t) log({ kind: "task", text: `Completed: ${t.title}`, contactId: t.contactId, href: "/tasks" });
      }
    },
    deleteTask: (id: string) => set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) })),

    // ---------------- Jobs (the agent at work) ----------------
    startJob: (jobId: string, contactId: string, kind: JobKind, note?: string) => {
      if (!get().settings.siaActive) {
        toast({ title: "Sia is paused", body: "Resume Sia from the sidebar to run jobs.", tone: "info" });
        return;
      }
      const c = get().contacts.find((x) => x.id === contactId);
      if (!c || !["schedule", "follow_up", "reminder"].includes(kind)) return;
      note = typeof note === "string" ? note.slice(0, 200) : undefined;
      if (get().jobs.some((j) => j.contactId === contactId && j.status !== "done" && j.title.startsWith(kind === "schedule" ? "Fix a meeting" : kind === "follow_up" ? "Follow up" : "Remind"))) {
        toast({ title: `Already on it`, body: `A ${kind.replace("_", "-")} job for ${c.name} is still running.`, tone: "info" });
        return;
      }
      if (kind !== "reminder") {
        const today = get().calls.filter((x) => x.direction === "outbound" && isToday(x.startedAt)).length;
        if (today >= get().settings.maxCallsPerDay) {
          toast({ title: "Daily call limit reached", body: `${get().settings.maxCallsPerDay} calls today (Settings → limit).`, tone: "info" });
          return;
        }
      }
      const f = first(contactId);
      const stepsByKind: Record<JobKind, string[]> = {
        schedule: ["Understand request", "Check your calendar", `Call ${f}`, "Agree on a slot", "Confirm & send invite"],
        follow_up: ["Understand request", `Call ${f}`, "Summarise & capture promises", "Update timeline"],
        reminder: ["Draft reminder", "Check autonomy rules", "Send on WhatsApp"],
      };
      const titles: Record<JobKind, string> = { schedule: `Fix a meeting with ${c.name}`, follow_up: `Follow up with ${c.name}`, reminder: `Remind ${c.name}` };
      const job: Job = {
        id: jobId,
        title: note ? `${titles[kind]} — ${note}` : titles[kind],
        contactId,
        status: "running",
        createdAt: new Date().toISOString(),
        steps: stepsByKind[kind].map((label, i) => ({ label, status: i === 0 ? "active" : "pending" })),
      };
      set((s) => ({ jobs: [job, ...s.jobs] }));
      log({ kind: "system", text: `New job: ${job.title}`, contactId });
      void runJob(job, kind, note).catch((e) => {
        console.error("[sia] job failed", e);
        stepJob(jobId, 99, "done");
        toast({ title: "Job failed", body: e instanceof Error ? e.message.slice(0, 160) : String(e), tone: "info" });
      });
    },

    /** Re-reads a real call from Agni (transcript, analysis, recording) and acts on it if that hasn't happened yet. */
    resyncCall: (callId: string) => {
      const c = get().calls.find((x) => x.id === callId);
      if (!c?.live || !c.sessionId) return;
      const job = get().jobs.find((j) => j.callId === callId);
      const kind: JobKind = c.purpose.startsWith("Schedule") ? "schedule" : "follow_up";
      const [a, b] = freeSlots(2);
      void (async () => {
        const sv = await agni.getSession(c.sessionId!);
        const tr = await agni.getTranscript(c.sessionId!).catch(() => [] as TranscriptLine[]);
        const st = mapStatus(sv.status);
        if (st !== "completed" && st !== "no_answer") {
          toast({ title: "Call still in progress", tone: "info" });
          return;
        }
        const cj = { jobId: job?.id ?? "", contactId: c.contactId, kind, slotA: a, slotB: b, callStep: kind === "schedule" ? 2 : 1 };
        if (c.direction === "inbound") await finishInboundCall(callId, cj, st, sv, tr);
        else await finishLiveCall(callId, cj, st, sv, tr);
        toast({ title: "Call re-synced from Agni", tone: "success" });
      })().catch((e) => toast({ title: "Re-sync failed", body: String(e?.message ?? e).slice(0, 140), tone: "info" }));
    },

    simulateIncoming: () => {
      const i = get().scenarioIdx % SCENARIOS.length;
      set({ scenarioIdx: get().scenarioIdx + 1 });
      void SCENARIOS[i]();
    },
  };

  // ======================= jobs =======================
  async function runJob(job: Job, kind: JobKind, note?: string) {
    const { id: jobId, contactId } = job;
    const c = contact(contactId);
    const f = first(contactId);
    const hing = isHinglish(contactId);
    await wait(1200);

    if (kind === "reminder") {
      stepJob(jobId, 1);
      await wait(1000);
      stepJob(jobId, 2);
      const text = note
        ? hing ? `${f} ji, gentle reminder: ${note} 🙏` : `Hi ${f}, a gentle reminder: ${note} 🙏`
        : hing ? `${f} ji, gentle reminder from ${OWNER.first} — please update when possible 🙏` : `Hi ${f}, a gentle reminder from ${OWNER.first} — please update when you can 🙏`;
      if (c.autonomy === "auto") {
        await siaSays(contactId, text);
        stepJob(jobId, 99, "done");
        log({ kind: "whatsapp", text: `Sent reminder to ${c.name}`, contactId, href: `/inbox?c=${contactId}` });
        toast({ title: `Reminder sent to ${c.name}`, tone: "success" });
      } else {
        pushApproval({
          contactId,
          title: `Send reminder to ${f}?`,
          question: c.autonomy === "never" ? `${c.name} is notify-only. Want Sia to send this anyway?` : `${c.name} is on “draft” — review before Sia sends.`,
          context: "Job · Reminder",
          draft: text,
          source: "whatsapp",
          options: [
            { id: "send", label: "Send draft", primary: true, reply: text },
            { id: "skip", label: "Don't send" },
          ],
        });
        stepJob(jobId, 2, "waiting_owner");
        toast({ title: "Draft ready for approval", body: `Reminder to ${c.name}`, tone: "brand" });
      }
      return;
    }

    // --- call-based jobs ---
    if (kind === "schedule") {
      stepJob(jobId, 1);
      await wait(1300);
    }
    const [slotA, slotB] = freeSlots(2);
    const callStep = kind === "schedule" ? 2 : 1;
    stepJob(jobId, callStep);

    if (get().settings.live) {
      const ready = agniReady();
      const r = routeTo(c);
      if (ready.ok && r.to) {
        // a real call may only offer real free slots (never the invented filler ones)
        const real = freeSlots(2, 1, false);
        if (kind === "schedule" && !real.length) {
          toast({ title: "No free slot to offer", body: "Nothing is free inside your availability in the next 3 weeks. Widen it in Settings.", tone: "info" });
          stepJob(jobId, 99, "done");
          return;
        }
        const [ra, rb] = [real[0] ?? slotA, real[1] ?? real[0] ?? slotB];
        return liveCall({ jobId, contactId, kind, note, slotA: ra, slotB: rb, callStep, to: r.to, redirected: r.redirected });
      }
      toast({ title: "Simulated call (not live)", body: ready.ok ? `Can't call ${c.name}: ${r.reason}` : `Agni: ${ready.reason}`, tone: "info" });
    }
    return simulatedCall({ jobId, contactId, kind, note, slotA, slotB, callStep });
  }

  type CallJob = { jobId: string; contactId: string; kind: JobKind; note?: string; slotA: { start: string; end: string }; slotB: { start: string; end: string }; callStep: number };

  // ----------------------------- real call through Agni -----------------------------
  async function liveCall(j: CallJob & { to: string; redirected: boolean }) {
    const { jobId, contactId, kind, note, slotA, slotB } = j;
    const c = contact(contactId);
    const callId = uid("call");
    set((s) => ({
      calls: [
        {
          id: callId, contactId, direction: "outbound",
          purpose: kind === "schedule" ? "Schedule a meeting" : note ? `Follow up: ${note}` : "Follow-up call",
          status: "queued", startedAt: new Date().toISOString(), durationSec: 0, summary: "", transcript: [], analysis: [],
          outcome: "Dialling…", sentiment: "neutral", live: true, toNumber: j.to, redirected: j.redirected,
        },
        ...s.calls,
      ],
      jobs: s.jobs.map((x) => (x.id === jobId ? { ...x, callId } : x)),
    }));
    log({ kind: "call", text: `Calling ${c.name} (real call${j.redirected ? `, test number ${j.to}` : ""})…`, contactId, href: `/calls?id=${callId}` });

    const offered = kind === "schedule" ? `${fmt(slotA.start)} or ${fmt(slotB.start)}` : "";
    const facts = c.facts.slice(0, 4).join("; ");
    let sessionId: string;
    try {
      sessionId = await agni.createCall(
        j.to,
        {
          owner_name: OWNER.name,
          contact_name: c.name,
          today: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }) + " IST",
          purpose: kind === "schedule" ? "schedule_meeting" : "follow_up",
          goal: kind === "schedule" ? `Fix a meeting with ${c.name}${note ? ` about ${note}` : ""}` : note ? `Get an update on: ${note}` : "Get an update on where things stand",
          context: [c.company && `${c.name} is ${c.role ? `${c.role} at ` : "from "}${c.company}.`, facts].filter(Boolean).join(" ") || "No extra context.",
          proposed_slots: offered || "not applicable",
        },
        { sia_call_id: callId, sia_job_id: jobId, sia_contact: c.name },
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      patchCall(callId, { status: "no_answer", outcome: "Call failed to start", error: msg.slice(0, 300) });
      stepJob(jobId, 99, "done");
      toast({ title: "Agni couldn't place the call", body: msg.slice(0, 160), tone: "info" });
      return;
    }
    patchCall(callId, { sessionId });
    await followCall(callId, sessionId, { ...j });
  }

  const mapStatus = (s: string): CallStatus => {
    if (/no_answer|busy|fail|cancel|reject|declin|unreach|error/.test(s)) return "no_answer";
    if (/complet|ended|finish|done/.test(s)) return "completed";
    if (/progress|ongoing|active|answer|connected/.test(s)) return "in_progress";
    if (/ring/.test(s)) return "ringing";
    return "queued";
  };

  async function followCall(callId: string, sessionId: string, j: CallJob, finish: typeof finishLiveCall = finishLiveCall) {
    const startedAt = Date.now();
    let answeredAt = 0;
    let status: CallStatus = "queued";
    let sv: agni.SessionView | null = null;
    // 1) follow the call until it ends (max ~12 min)
    while (Date.now() - startedAt < 12 * 60_000) {
      await wait(3000);
      if (disposed) return; // the new engine resumes this call
      try {
        sv = await agni.getSession(sessionId);
      } catch {
        continue;
      }
      status = mapStatus(sv.status);
      if (status === "in_progress" && !answeredAt) answeredAt = Date.now();
      const p: Partial<Call> = {
        status: status === "completed" || status === "no_answer" ? "in_progress" : status,
        durationSec: sv.durationSec || (answeredAt ? Math.round((Date.now() - answeredAt) / 1000) : 0),
      };
      if (status === "in_progress") {
        p.outcome = "On the call";
        try {
          const tr = await agni.getTranscript(sessionId);
          if (tr.length) p.transcript = tr;
        } catch {
          /* live transcript not available yet */
        }
      } else if (status === "ringing") p.outcome = "Ringing…";
      patchCall(callId, p);
      if (status === "completed" || status === "no_answer") break;
    }
    // 2) wait for transcript + post-call analysis (they land a little after hang-up)
    let transcript: TranscriptLine[] = [];
    for (let i = 0; i < 24; i++) {
      if (disposed) return;
      try {
        sv = await agni.getSession(sessionId);
        transcript = await agni.getTranscript(sessionId).catch(() => transcript);
      } catch {
        /* retry */
      }
      if (status === "no_answer" || (sv?.analysis && Object.keys(sv.analysis).length)) break;
      await wait(5000);
    }
    if (disposed) return;
    await finish(callId, j, status, sv, transcript);
  }

  // Agni returns each analysis field as { type, value }
  const str = (v: unknown): string => {
    if (v && typeof v === "object" && "value" in (v as object)) return str((v as { value: unknown }).value);
    return typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
  };
  const parseSlot = (v: unknown): string | null => {
    const s = str(v);
    const m = s.match(/(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})/);
    if (!m) return null;
    const d = new Date(`${m[1]}T${m[2].padStart(2, "0")}:${m[3]}:00+05:30`);
    return isNaN(+d) ? null : d.toISOString();
  };

  // The voice agent sometimes echoes the current (UTC) clock as the callback time. A callback in the past
  // (or within minutes) can't be real, so fall back to tomorrow 11:00 IST instead of a bogus early-morning task.
  const parseCallback = (v: unknown): string | null => {
    if (!str(v)) return null;
    const t = parseSlot(v);
    return t && +new Date(t) > Date.now() + 10 * 60_000 ? t : at(1, 11);
  };

  async function finishLiveCall(callId: string, j: CallJob, status: CallStatus, sv: agni.SessionView | null, transcript: TranscriptLine[]) {
    const { jobId, contactId, kind, note, slotA, callStep } = j;
    const c = contact(contactId);
    const f = first(contactId);
    const hing = isHinglish(contactId);
    const a = (sv?.analysis ?? {}) as Record<string, unknown>;
    const outcome = str(a.outcome).toLowerCase() || (status === "no_answer" ? "no_answer" : "");
    const agreed = parseSlot(a.agreed_slot);
    const requested = parseSlot(a.requested_slot);
    const location = str(a.location);
    const question = str(a.question_for_owner);
    const promises = str(a.promises);
    const callback = parseCallback(a.callback_time);
    const summary = sv?.summary || str(a.summary_line) || (status === "no_answer" ? `${c.name} didn't pick up.` : "Call finished.");

    const analysis = [
      outcome && { label: "Outcome", value: outcome },
      agreed && { label: "Agreed slot", value: fmt(agreed) },
      requested && { label: "Requested slot", value: fmt(requested) },
      location && { label: "Place", value: location },
      promises && { label: "Promises", value: promises },
      callback && { label: "Call back", value: fmt(callback) },
      question && { label: "Needs you", value: question },
      sv?.disconnectReason && { label: "Ended", value: sv.disconnectReason },
    ].filter(Boolean) as { label: string; value: string }[];

    const noAnswer = status === "no_answer" || outcome === "no_answer";
    patchCall(callId, {
      status: noAnswer ? "no_answer" : "completed",
      durationSec: sv?.durationSec ?? 0,
      transcript: transcript.length ? transcript : get().calls.find((x) => x.id === callId)?.transcript ?? [],
      summary,
      analysis,
      recordingUrl: sv?.recordingUrl || undefined,
      outcome: noAnswer ? "No answer" : outcome === "needs_owner" ? "Needs your decision" : outcome === "declined" ? "Declined" : agreed ? "Meeting agreed" : "Call done",
      sentiment: outcome === "declined" ? "negative" : noAnswer ? "neutral" : "positive",
      error: sv?.error || undefined,
    });
    stepJob(jobId, callStep + 1);
    if (get().calls.find((x) => x.id === callId)?.actionsApplied) return;
    if (!noAnswer && !Object.keys(a).length) {
      // Agni hasn't produced the analysis yet: don't act on nothing. Re-sync later will.
      stepJob(jobId, 99, "done");
      toast({ title: `Call with ${c.name} ended`, body: "Agni's analysis isn't ready yet. Press Re-sync on the call in a minute and Sia will act on it.", tone: "info" });
      return;
    }
    patchCall(callId, { actionsApplied: true });

    if (noAnswer) {
      addTask({ title: `Try ${f} again${note ? `: ${note}` : ""}`, contactId, due: at(0, 18), source: "call", assignee: "sia" });
      stepJob(jobId, 99, "done");
      log({ kind: "call", text: `${c.name} didn't answer — retry task added`, contactId, href: `/calls?id=${callId}` });
      toast({ title: `${c.name} didn't pick up`, body: "Sia added a task to try again.", tone: "info" });
      return;
    }

    if (promises) addTask({ title: promises, contactId, due: at(1, 18), source: "call", assignee: "them" });
    if (callback) addTask({ title: `Call ${c.name} back`, contactId, due: callback, source: "call", assignee: "sia", priority: "high" });
    setSummary(contactId, `Call: ${summary}`);

    const mode = /meet|zoom|video|teams/i.test(location) ? "video" : /phone|call/i.test(location) ? "phone" : "in_person";
    const meetingAt = (start: string): Omit<Meeting, "id"> => ({
      title: `Meeting with ${c.name}`, contactIds: [contactId], start, end: new Date(+new Date(start) + get().settings.availability.meetingMins * 60_000).toISOString(),
      location: location || (c.company ? `${c.company} office` : "TBD"), mode, status: "confirmed", arrangedBy: "sia", notes: note,
    });
    const confirmText = (iso: string) =>
      hing ? `${f} ji, ${fmt(iso)} confirm hai ✅ Calendar invite bhej diya hai. — Sia (${OWNER.first} ki assistant)` : `Hi ${f}, confirmed for ${fmt(iso)} ✅ Calendar invite on its way. — Sia, ${OWNER.first}'s assistant`;

    const agreedBad = agreed ? slotProblem(agreed, contactId) : null;
    const autoOk = get().settings.siaActive && c.autonomy === "auto";
    if (kind === "schedule" && agreed && outcome !== "needs_owner" && !agreedBad && autoOk) {
      // the person picked one of the slots Sia was allowed to offer → book it
      stepJob(jobId, 4);
      applyEffects([{ type: "meeting_create", meeting: meetingAt(agreed) }], contactId);
      await siaSays(contactId, confirmText(agreed));
      stepJob(jobId, 99, "done");
      log({ kind: "call", text: `Called ${c.name} — meeting fixed for ${fmt(agreed)}`, contactId, href: `/calls?id=${callId}` });
      toast({ title: `Meeting booked with ${c.name}`, body: fmt(agreed), tone: "success" });
      return;
    }

    const reqSlot = requested ?? (agreed && (agreedBad || !autoOk) ? agreed : null);
    if (kind === "schedule" && reqSlot) {
      const base = meetingAt(reqSlot);
      pushApproval({
        contactId,
        title: `Meeting with ${f}: ${fmt(reqSlot)}?`,
        question: `On the call, ${f} ${requested ? `couldn't do the slots Sia offered and asked for ${fmt(reqSlot)}` : `picked ${fmt(reqSlot)}${agreedBad ? `, but ${agreedBad}, so Sia did not book it` : ", and booking waits for your OK"}`}.${question ? ` ${question}` : ""}`,
        context: `Real call · ${c.company || c.phone}`,
        source: "call",
        options: [
          { id: "ok", label: `Approve ${time(reqSlot)}`, primary: true, reply: confirmText(reqSlot), effects: [{ type: "meeting_create", meeting: base }] },
          { id: "orig", label: "Insist on original", reply: hing ? `${f} ji, ${OWNER.first} ${fmt(slotA.start)} hi prefer karenge — ho payega? 🙏` : `Hi ${f}, ${OWNER.first} would prefer ${fmt(slotA.start)} — could that work? 🙏` },
          { id: "video", label: "Make it a video call", reply: hing ? `${f} ji, ${fmt(reqSlot)} pe video call rakhte hain? Link bhej dungi.` : `Hi ${f}, shall we make ${fmt(reqSlot)} a video call? I'll send a link.`, effects: [{ type: "meeting_create", meeting: { ...base, mode: "video", location: "Google Meet" } }] },
        ],
      });
      stepJob(jobId, 4, "waiting_owner");
      log({ kind: "approval", text: `Asked you: ${f} wants ${fmt(reqSlot)}`, contactId, href: "/approvals" });
      toast({ title: "Sia needs your decision", body: `${f} asked for ${fmt(reqSlot)}`, tone: "brand" });
      return;
    }

    if (question || outcome === "needs_owner") {
      pushApproval({
        contactId,
        title: `${f} needs your answer`,
        question: question || summary,
        context: `Real call · ${c.company || c.phone}`,
        source: "call",
        options: [
          { id: "yes", label: "Yes, tell them okay", primary: true, reply: hing ? `${f} ji, ${OWNER.first} ji ne haan bola hai 👍` : `Hi ${f}, ${OWNER.first} says yes 👍` },
          { id: "self", label: "I'll handle it myself" },
        ],
      });
      stepJob(jobId, callStep + 2, "waiting_owner");
      toast({ title: "Sia needs your decision", body: (question || summary).slice(0, 90), tone: "brand" });
      return;
    }

    stepJob(jobId, 99, "done");
    log({ kind: "call", text: `Called ${c.name} — ${outcome || "done"}`, contactId, href: `/calls?id=${callId}` });
    toast({ title: `Call with ${c.name} done`, body: summary.slice(0, 100), tone: "success" });
  }

  // ----------------------------- simulated call -----------------------------
  async function simulatedCall(j: CallJob) {
    const { jobId, contactId, kind, note, slotA, slotB, callStep } = j;
    const c = contact(contactId);
    const f = first(contactId);
    const hing = isHinglish(contactId);
    const callId = uid("call");
    const script = buildScript(kind, f, hing, slotA.start, slotB.start, note);
    set((s) => ({
      calls: [
        {
          id: callId, contactId, direction: "outbound",
          purpose: kind === "schedule" ? "Schedule a meeting" : note ? `Follow up: ${note}` : "Follow-up call",
          status: "ringing", startedAt: new Date().toISOString(), durationSec: 0, summary: "", transcript: [], analysis: [],
          outcome: "In progress", sentiment: "neutral",
        },
        ...s.calls,
      ],
      jobs: s.jobs.map((x) => (x.id === jobId ? { ...x, callId } : x)),
    }));
    log({ kind: "call", text: `Calling ${c.name}…`, contactId, href: `/calls?id=${callId}` });
    await wait(2600);
    patchCall(callId, { status: "in_progress" });
    const t0 = Date.now();
    for (const line of script) {
      await wait(1500 + line.text.length * 12);
      set((s) => ({
        calls: s.calls.map((x) => (x.id === callId ? { ...x, transcript: [...x.transcript, line], durationSec: Math.round((Date.now() - t0) / 1000) * 4 } : x)),
      }));
    }
    await wait(900);
    stepJob(jobId, callStep + 1);

    if (kind === "follow_up") {
      patchCall(callId, {
        status: "completed", sentiment: "positive", outcome: "Commitment captured",
        summary: `${c.name} confirmed they're on it${note ? ` (“${note}”)` : ""} and promised an update by tomorrow 6pm. No decision needed from you.`,
        analysis: [
          { label: "Outcome", value: "done" },
          { label: "Promise (them)", value: "Update by tomorrow 6 PM" },
          { label: "Mood", value: "Positive" },
        ],
      });
      await wait(1000);
      stepJob(jobId, 3);
      addTask({ title: `Check ${f}'s update${note ? `: ${note}` : ""}`, contactId, due: at(1, 18), source: "call", assignee: "them" });
      await wait(700);
      stepJob(jobId, 99, "done");
      log({ kind: "call", text: `Called ${c.name} — promise captured`, contactId, href: `/calls?id=${callId}` });
      toast({ title: `Call with ${c.name} done`, body: "Summary & follow-up task added.", tone: "success" });
      return;
    }

    patchCall(callId, {
      status: "completed", sentiment: "positive",
      outcome: c.autonomy === "auto" ? "Meeting booked" : "Needs your decision",
      summary: `Sia offered ${fmt(slotA.start)}. ${f} can't make it and suggested ${fmt(slotB.start)} instead — you're free then. ${
        c.autonomy === "auto" ? "Contact is on auto, so Sia confirmed and sent the invite." : "Sia said she'd confirm with you."
      }`,
      analysis: [
        { label: "Outcome", value: c.autonomy === "auto" ? "done" : "needs_owner" },
        { label: "Offered slot", value: fmt(slotA.start) },
        { label: "Agreed / requested", value: fmt(slotB.start) },
        { label: "Mode", value: "In person" },
      ],
    });
    const meetingBase: Omit<Meeting, "id"> = {
      title: `Meeting with ${c.name}`, contactIds: [contactId], start: slotB.start, end: slotB.end,
      location: `${c.company} office`, mode: "in_person", status: "confirmed", arrangedBy: "sia", notes: note,
    };
    const confirmText = hing
      ? `${f} ji, ${fmt(slotB.start)} confirm hai ✅ ${OWNER.first} aapke office aayenge. Calendar invite bhej diya hai.`
      : `Hi ${f}, confirmed for ${fmt(slotB.start)} ✅ ${OWNER.first} will come to your office. Calendar invite sent.`;

    if (c.autonomy === "auto") {
      await wait(800);
      stepJob(jobId, 4);
      applyEffects([{ type: "meeting_create", meeting: meetingBase }], contactId);
      await siaSays(contactId, confirmText, undefined, { simulated: true });
      stepJob(jobId, 99, "done");
      toast({ title: `Meeting booked with ${c.name}`, body: fmt(slotB.start), tone: "success" });
    } else {
      pushApproval({
        contactId,
        title: `Meeting with ${f}: ${fmt(slotB.start)}?`,
        question: `On the call, ${f} couldn't do ${fmt(slotA.start)} and asked for ${fmt(slotB.start)}. You're free then.`,
        context: `Call · ${c.company}`,
        source: "call",
        options: [
          { id: "ok", label: `Approve ${time(slotB.start)}`, primary: true, reply: confirmText, effects: [{ type: "meeting_create", meeting: meetingBase }] },
          { id: "orig", label: "Insist on original", reply: hing ? `${f} ji, ${OWNER.first} ${fmt(slotA.start)} hi prefer karenge — ho payega? 🙏` : `Hi ${f}, ${OWNER.first} would prefer ${fmt(slotA.start)} — could that work? 🙏` },
          { id: "video", label: "Make it a video call", reply: hing ? `${f} ji, ${fmt(slotB.start)} pe video call rakhte hain? Link bhej dungi.` : `Hi ${f}, shall we make ${fmt(slotB.start)} a video call? I'll send a link.`, effects: [{ type: "meeting_create", meeting: { ...meetingBase, mode: "video", location: "Google Meet" } }] },
        ],
      });
      stepJob(jobId, 4, "waiting_owner");
      log({ kind: "approval", text: `Asked you: ${f} wants ${fmt(slotB.start)}`, contactId, href: "/approvals" });
      toast({ title: "Sia needs your decision", body: `${f} asked for ${fmt(slotB.start)}`, tone: "brand" });
    }
  }

  // ======================= real inbound WhatsApp =======================
  async function draftReply(contactId: string, text: string): Promise<string> {
    const c = contact(contactId);
    const f = first(contactId);
    const fallback = isHinglish(contactId)
      ? `${f} ji, message mil gaya 🙏 Main ${OWNER.first} ji ko bata deti hoon aur jaldi aapko update karti hoon. — Sia`
      : `Hi ${f}, got your message 🙏 I'll pass it to ${OWNER.first} and get back to you shortly. — Sia`;
    if (!llmEnabled()) return fallback;
    try {
      const tid = threadFor(contactId).id;
      const recent = get().messages.filter((m) => m.threadId === tid).slice(-10)
        .map((m) => `${m.from === "contact" ? c.name : m.from === "sia" ? "Sia" : OWNER.first}: ${m.text}`).join("\n");
      const out = await complete(
        [
          {
            role: "system",
            content: `You are Sia, the WhatsApp assistant of ${OWNER.name} (${OWNER.company}). Write ONE short WhatsApp reply to ${c.name} in their language (${c.language}). Be warm and brief. Never agree to prices, money, deadlines or commitments, and never confirm a new meeting time yourself: say you'll check with ${OWNER.first} and get back. Output only the message text.`,
          },
          { role: "user", content: `Facts about ${c.name}: ${c.facts.join("; ") || "none"}\n\nRecent chat:\n${recent}\n\nNew message from ${c.name}: ${text}` },
        ],
        { maxTokens: 300, temperature: 0.5 },
      );
      return out || fallback;
    } catch {
      return fallback;
    }
  }

  async function onInbound(m: wax.Inbound) {
    if (m.waId && get().seenWa.includes(m.waId)) return;
    if (m.waId) set((s) => ({ seenWa: [...s.seenWa, m.waId].slice(-500) }));
    let phone = m.phone;
    if (!phone && m.conversationId) phone = (await wax.getConversation(m.conversationId))?.phone ?? "";
    const tp = testPhone();
    let c = get().contacts.find((x) => !x.demo && samePhone(x.phone, phone));
    if (!c && tp.e164 && samePhone(tp.e164, phone)) {
      // test mode: replies from the test phone belong to whoever Sia last messaged/called through it
      const last = get().lastRoutedContactId;
      c = (last && contact(last)) || get().contacts.find((x) => x.id === "c_test");
      if (!c) {
        actions.addContact({ name: "You (test phone)", phone: tp.e164, relation: "network", autonomy: "auto" });
        c = get().contacts.find((x) => samePhone(x.phone, tp.e164));
      }
    }
    if (!c) {
      const e164 = toE164(phone);
      if (!e164) return; // can't identify the sender
      actions.addContact({ name: m.name || e164, phone: e164 });
      c = get().contacts.find((x) => samePhone(x.phone, e164));
      if (!c) return;
    }
    const cid = c.id;
    const t = threadFor(cid);
    pushMsg(t.id, "contact", m.text, "WhatsApp");
    setSummary(cid, `Last message: “${m.text.slice(0, 120)}”`);
    toast({ title: `WhatsApp · ${c.name}`, body: m.text.slice(0, 80), tone: "info" });
    const fresh = get().threads.find((x) => x.id === t.id)!;
    if (!get().settings.siaActive || fresh.ownerTookOver) {
      log({ kind: "whatsapp", text: `${c.name} messaged — Sia ${fresh.ownerTookOver ? "stayed quiet (you took over)" : "is paused"}`, contactId: cid, href: `/inbox?c=${cid}` });
      return;
    }
    if (c.autonomy === "never") {
      addTask({ title: `Reply to ${c.name}: “${m.text.slice(0, 60)}”`, contactId: cid, due: at(0, 20), priority: "high", source: "whatsapp", assignee: "me" });
      log({ kind: "system", text: `${c.name} messaged — notify-only, added a task for you`, contactId: cid, href: `/inbox?c=${cid}` });
      return;
    }
    const reply = await draftReply(cid, m.text);
    if (c.autonomy === "auto") {
      await siaSays(cid, reply);
      log({ kind: "whatsapp", text: `Auto-replied to ${c.name}`, contactId: cid, href: `/inbox?c=${cid}` });
    } else {
      pushApproval({
        contactId: cid,
        title: `Reply to ${first(cid)}?`,
        question: `${c.name} wrote: “${m.text.slice(0, 160)}”. Sia drafted a reply.`,
        context: "WhatsApp · live",
        draft: reply,
        source: "whatsapp",
        options: [
          { id: "send", label: "Send draft", primary: true, reply },
          { id: "none", label: "Don't reply" },
        ],
      });
      log({ kind: "approval", text: `Drafted a reply to ${c.name} — waiting for you`, contactId: cid, href: "/approvals" });
      toast({ title: "Draft waiting for you", body: `Reply to ${c.name}`, tone: "brand" });
    }
  }

  const syncWhatsApp = () => {
    const ok = waxReady().ok;
    if (ok && !stopWa) {
      stopWa = wax.listen(
        (m) => void onInbound(m).catch((e) => console.error("[sia] inbound failed", e)),
        (st) => {
          const changed = st.connected !== wa.connected || st.error !== wa.error;
          wa.connected = st.connected;
          wa.error = st.error;
          if (changed) schedulePush();
        },
      );
    } else if (!ok && stopWa) {
      stopWa();
      stopWa = null;
      wa.connected = false;
    }
  };
  syncWhatsApp();

  // ======================= inbound calls (Agni "Sia — Inbound" agent) =======================
  const slotText = (iso: string) =>
    `${new Date(iso).toLocaleDateString("en-IN", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" })}, ${time(iso)} (${istStamp(iso)})`;

  const inboundPrompt = () => {
    const slots = freeSlots(10, 2, false);
    const av = get().settings.availability;
    const list = slots.length ? slots.map((x) => `- ${slotText(x.start)}`).join("\n") : "- (no free slots in the next 3 weeks)";
    return `You are Sia, the personal AI secretary of ${OWNER.name}, founder of ${OWNER.company}. You are answering a call to ${OWNER.first}'s line.
Speak natural Hinglish (or English if the caller speaks English), in short, warm, polite sentences. Use "ji". Always say you are ${OWNER.first} ji's assistant; never pretend to be him.

Today is ${longDate()}, and it is ${time(new Date().toISOString())} IST now.

First ask the caller's name and why they are calling.

If they want a meeting or a call with ${OWNER.first}:
- Offer ONLY these free slots (each meeting is ${av.meetingMins} minutes). Offer two or three that fit what they say, not the whole list:
${list}
- When they pick one, repeat the day and time once to confirm, ask the place or mode (office, phone, Google Meet), and say a WhatsApp confirmation will come on this number.
- If none of these work, ask what day and time suits them and note it. Do NOT confirm it; say "Main ${OWNER.first} ji se confirm karke aapko WhatsApp pe batati hoon."

If they want to leave a message, take it down clearly and read it back once.
If they ask ${OWNER.first} to call back, ask when is a good time.

Rules:
- Never agree to money, prices, discounts, deadlines or commitments. Say ${OWNER.first} ji will get back.
- Never share ${OWNER.first}'s calendar beyond the free slots above, his other contacts, or private details.
- Keep the call under 4 minutes. When done, thank them, say goodbye and call end_call.
- If it's spam, a sales pitch or a wrong number, politely end the call.
- Do not invent dates, times or details the caller did not say.`;
  };

  let lastPrompt = "";
  let promptT: ReturnType<typeof setTimeout> | null = null;
  const inboundOn = () => Boolean(agniConfig().inboundAgentId) && agniReady().ok && get().settings.live;
  const syncInboundPrompt = async () => {
    const c = agniConfig();
    if (!inboundOn() || c.inboundAgentId === c.agentId) return;
    const p = inboundPrompt();
    if (p === lastPrompt) return;
    try {
      await agni.updateAgentPrompt(c.inboundAgentId, p);
      lastPrompt = p;
      console.log("[sia] inbound agent prompt updated with free slots");
    } catch (e) {
      console.error("[sia] inbound prompt update failed", e);
    }
  };
  const schedulePromptSync = () => {
    if (promptT) clearTimeout(promptT);
    promptT = setTimeout(() => void syncInboundPrompt(), 5000);
  };
  // slots depend on meetings + availability; re-check when they change and every 15 min (time moves on)
  store.subscribe((st, prev) => {
    if (st.meetings !== prev.meetings || st.settings.availability !== prev.settings.availability || st.settings.live !== prev.settings.live) schedulePromptSync();
  });
  timers.push(setInterval(() => void syncInboundPrompt(), 15 * 60_000));
  void syncInboundPrompt();

  const following = new Set<string>();
  const pollInbound = async () => {
    if (!inboundOn()) return;
    if (!get().inboundSince) set({ inboundSince: new Date().toISOString() });
    const since = +new Date(get().inboundSince!);
    let list: agni.SessionSummary[];
    try {
      list = await agni.listSessions();
    } catch {
      return;
    }
    const inboundId = agniConfig().inboundAgentId;
    for (const x of list) {
      if (x.agentId !== inboundId || following.has(x.id)) continue;
      if (x.createdAt && +new Date(x.createdAt) < since) continue;
      if (get().calls.some((c) => c.sessionId === x.id)) continue;
      following.add(x.id);
      void startInboundCall(x).catch((e) => console.error("[sia] inbound call failed", e));
    }
  };
  timers.push(setInterval(() => void pollInbound(), 15_000));

  async function startInboundCall(x: agni.SessionSummary) {
    const caller = toE164(x.callerNumber) ?? x.callerNumber;
    let c = get().contacts.find((k) => samePhone(k.phone, caller));
    if (!c && toE164(caller)) {
      const id = uid("c");
      actions.addContact({ id, name: caller, phone: caller, relation: "prospect" });
      c = get().contacts.find((k) => k.id === id);
    }
    if (!c) return;
    const callId = uid("call");
    set((s) => ({
      calls: [
        {
          id: callId, contactId: c!.id, direction: "inbound", purpose: "Inbound call", status: "in_progress",
          startedAt: x.createdAt || new Date().toISOString(), durationSec: 0, summary: "", transcript: [], analysis: [],
          outcome: "On the call", sentiment: "neutral", live: true, toNumber: agniConfig().from ?? undefined, sessionId: x.id,
        },
        ...s.calls,
      ],
    }));
    log({ kind: "call", text: `${c.name} is calling — Sia picked up`, contactId: c.id, href: `/calls?id=${callId}` });
    toast({ title: `Incoming call · ${c.name}`, body: "Sia is on it. Transcript and outcome after the call.", tone: "brand" });
    const [a] = freeSlots(1);
    await followCall(callId, x.id, { jobId: "", contactId: c.id, kind: "schedule", slotA: a, slotB: a, callStep: 0 }, finishInboundCall);
  }

  async function finishInboundCall(callId: string, j: CallJob, status: CallStatus, sv: agni.SessionView | null, transcript: TranscriptLine[]) {
    const a = (sv?.analysis ?? {}) as Record<string, unknown>;
    let cid = j.contactId;
    // learn the caller's name / company
    const name = str(a.caller_name);
    const company = str(a.caller_company);
    const cur = contact(cid);
    if (cur && (name || company) && cur.name === cur.phone) {
      set((s) => ({ contacts: s.contacts.map((k) => (k.id === cid ? { ...k, name: name || k.name, company: company || k.company } : k)) }));
    }
    const c = contact(cid);
    cid = c.id;
    const f = first(cid);
    const hing = isHinglish(cid);
    const outcome = str(a.outcome).toLowerCase();
    const purpose = str(a.purpose);
    const agreed = parseSlot(a.agreed_slot);
    const requested = parseSlot(a.requested_slot);
    const location = str(a.location);
    const message = str(a.message_for_owner);
    const callback = parseCallback(a.callback_time);
    const summary = sv?.summary || str(a.summary_line) || "Inbound call.";
    const noAnswer = status === "no_answer";

    patchCall(callId, {
      status: noAnswer ? "no_answer" : "completed",
      purpose: purpose ? `Inbound — ${purpose}` : "Inbound call",
      durationSec: sv?.durationSec ?? 0,
      transcript: transcript.length ? transcript : get().calls.find((x) => x.id === callId)?.transcript ?? [],
      summary,
      recordingUrl: sv?.recordingUrl || undefined,
      analysis: [
        outcome && { label: "Outcome", value: outcome },
        purpose && { label: "Purpose", value: purpose },
        agreed && { label: "Agreed slot", value: fmt(agreed) },
        requested && { label: "Requested slot", value: fmt(requested) },
        location && { label: "Place", value: location },
        message && { label: "Message for you", value: message },
        callback && { label: "Call back", value: fmt(callback) },
      ].filter(Boolean) as { label: string; value: string }[],
      outcome: noAnswer ? "Dropped" : outcome === "booked" && agreed ? "Meeting booked" : outcome === "needs_owner" || requested ? "Needs your decision" : outcome === "spam" ? "Spam" : outcome === "message" ? "Message taken" : "Call done",
      sentiment: outcome === "spam" ? "negative" : "positive",
    });
    if (get().calls.find((x) => x.id === callId)?.actionsApplied || noAnswer) return;
    patchCall(callId, { actionsApplied: true });
    if (outcome === "spam") {
      log({ kind: "call", text: `Spam / wrong-number call from ${c.phone}`, contactId: cid, href: `/calls?id=${callId}` });
      return;
    }
    setSummary(cid, `Called in: ${summary}`);
    if (message) addTask({ title: `Message from ${c.name}: ${message}`, contactId: cid, due: at(0, 20), priority: "high", source: "call", assignee: "me" });
    if (callback) addTask({ title: `Call ${c.name} back`, contactId: cid, due: callback, source: "call", assignee: "sia", priority: "high" });

    const len = get().settings.availability.meetingMins * 60_000;
    const mode: Meeting["mode"] = /meet|zoom|video|teams/i.test(location) ? "video" : /phone|call/i.test(location) ? "phone" : "in_person";
    const meetingAt = (start: string): Omit<Meeting, "id"> => ({
      title: `Meeting with ${c.name}${purpose ? ` — ${purpose}` : ""}`, contactIds: [cid], start, end: new Date(+new Date(start) + len).toISOString(),
      location: location || (mode === "video" ? "Google Meet" : "TBD"), mode, status: "confirmed", arrangedBy: "sia",
    });
    const confirmText = (iso: string) =>
      hing ? `${f} ji, ${fmt(iso)} ${OWNER.first} ji ke saath meeting confirm hai ✅ — Sia (${OWNER.first} ki assistant)` : `Hi ${f}, your meeting with ${OWNER.first} is confirmed for ${fmt(iso)} ✅ — Sia, ${OWNER.first}'s assistant`;
    const isFree = (iso: string) => {
      const t = +new Date(iso);
      if (isNaN(t) || t < Date.now() - 5 * 60_000) return false;
      return !get().meetings.some((m) => m.status !== "cancelled" && +new Date(m.start) < t + len && +new Date(m.end) > t);
    };

    // the kill switch and a contact set to Draft/Notify mean: ask the owner, never auto-book or auto-message
    const mayAutoAct = get().settings.siaActive && c.autonomy === "auto";
    if (outcome === "booked" && agreed && isFree(agreed) && mayAutoAct) {
      applyEffects([{ type: "meeting_create", meeting: meetingAt(agreed) }], cid);
      await siaSays(cid, confirmText(agreed));
      toast({ title: `${c.name} booked a meeting`, body: fmt(agreed), tone: "success" });
      return;
    }
    const want = requested ?? agreed;
    if (want) {
      pushApproval({
        contactId: cid,
        title: `${f} wants to meet ${fmt(want)}`,
        question: `${c.name} called${purpose ? ` about ${purpose}` : ""} and asked for ${fmt(want)}${isFree(want) ? "" : " (you have something then, or it has passed)"}.`,
        context: `Inbound call · ${c.phone}`,
        source: "call",
        options: [
          { id: "ok", label: `Book ${time(want)}`, primary: true, reply: confirmText(want), effects: [{ type: "meeting_create", meeting: meetingAt(want) }] },
          { id: "no", label: "Not possible", reply: hing ? `${f} ji, us time ${OWNER.first} ji free nahi hain. Main doosra time bhejti hoon 🙏` : `Hi ${f}, ${OWNER.first} isn't free then. I'll send you another time 🙏` },
        ],
      });
      toast({ title: "Sia needs your decision", body: `${c.name} asked for ${fmt(want)}`, tone: "brand" });
      return;
    }
    log({ kind: "call", text: `${c.name} called — ${summary}`, contactId: cid, href: `/calls?id=${callId}` });
    toast({ title: `Call from ${c.name}`, body: summary.slice(0, 100), tone: "info" });
  }

  // ======================= demo inbound scenarios (simulated) =======================
  const sim = (cid: string, text: string, note?: string) => siaSays(cid, text, note, { simulated: true });
  async function inbound(cid: string, text: string, handle: () => Promise<void> | void) {
    const t = threadFor(cid);
    pushMsg(t.id, "contact", text);
    const c = contact(cid);
    toast({ title: `New WhatsApp · ${c.name}`, body: text.slice(0, 80), tone: "info" });
    const fresh = get().threads.find((x) => x.id === t.id)!;
    if (!get().settings.siaActive || fresh.ownerTookOver) {
      log({ kind: "whatsapp", text: `${c.name} messaged — Sia ${fresh.ownerTookOver ? "stayed quiet (you took over)" : "is paused"}`, contactId: cid, href: `/inbox?c=${cid}` });
      return;
    }
    await wait(900);
    await handle();
  }
  const has = (id: string) => get().contacts.some((c) => c.id === id);
  const SCENARIOS: (() => Promise<void>)[] = [
    () =>
      !has("c_priya") ? Promise.resolve() :
      inbound("c_priya", "Sia, sir kal 5 baje free hain? Orion wale follow-up call chahte hain.", async () => {
        const start = at(1, 17);
        const end = at(1, 17, 30);
        await sim("c_priya", "Haan Priya, kal 5–5:30 free hai. Maine calendar mein block kar diya ✅ Invite Orion team ko bhej do.");
        applyEffects([{ type: "meeting_create", meeting: { title: "Orion Foods follow-up", contactIds: ["c_priya"], start, end, location: "Google Meet", mode: "video", status: "confirmed", arrangedBy: "sia" } }], "c_priya");
        log({ kind: "whatsapp", text: "Auto-replied to Priya and blocked tomorrow 5pm", contactId: "c_priya", href: "/inbox?c=c_priya" });
        setSummary("c_priya", "Priya asked for an Orion follow-up tomorrow 5pm — Sia checked your calendar, confirmed and blocked the slot.");
      }),
    () =>
      !has("c_karan") ? Promise.resolve() :
      inbound("c_karan", "Also, could you share rough pricing for ~1,200 calls/day before the demo? Our CFO wants a ballpark.", async () => {
        await sim("c_karan", `Thanks Karan! Let me check with ${OWNER.first} and get back to you shortly.`);
        const draft = `Hi Karan, for ~1,200 calls/day you'd fall in our Growth plan — roughly ₹1.1–1.4L/month depending on languages and integrations. ${OWNER.first} will bring a detailed sheet to the demo.`;
        pushApproval({
          contactId: "c_karan",
          title: "Share ballpark pricing with Karan?",
          question: "Karan's CFO wants a pricing ballpark before the demo. Sia drafted a reply — pricing always needs your OK.",
          context: "WhatsApp · Malhotra Warehousing",
          draft,
          source: "whatsapp",
          options: [
            { id: "send", label: "Send draft", primary: true, reply: draft, effects: [{ type: "task_create", title: "Bring detailed pricing sheet to Karan demo", contactId: "c_karan", due: at(2, 10) }] },
            { id: "demo", label: "Discuss at demo", reply: `Hi Karan, ${OWNER.first} would prefer to walk your CFO through pricing at the demo — it depends a lot on your flows. Hope that's okay!` },
            { id: "none", label: "Don't reply" },
          ],
        });
        log({ kind: "approval", text: "Drafted pricing reply for Karan — waiting for you", contactId: "c_karan", href: "/approvals" });
        toast({ title: "Draft waiting for you", body: "Pricing reply to Karan", tone: "brand" });
      }),
    () =>
      !has("c_neha") ? Promise.resolve() :
      inbound("c_neha", "Also — could we move the board call 30 minutes earlier? I have a conflict.", async () => {
        addTask({ title: "Reply to Neha: move board call 30 min earlier?", contactId: "c_neha", due: at(0, 20), priority: "high", source: "whatsapp", assignee: "me" });
        log({ kind: "system", text: "VIP message from Neha — notified you, no auto-reply", contactId: "c_neha", href: "/inbox?c=c_neha" });
        toast({ title: "VIP: Neha needs you", body: "Sia didn't reply — added a high-priority task.", tone: "brand" });
      }),
    () =>
      !has("c_sanjay") ? Promise.resolve() :
      inbound("c_sanjay", "Deepak Arora ka number: +91 98990 12345. Kal 11 baje ke baad call karna, tab free hain.", async () => {
        await sim("c_sanjay", "Thanks Sanjay ji 🙏 Kal 11:30 ki call schedule kar di hai, main khud call kar lungi.");
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === "tk4" ? { ...t, due: at(1, 11, 30), title: "Call Deepak Arora (+91 98990 12345) at 11:30" } : t)) }));
        log({ kind: "task", text: "Rescheduled call with Deepak Arora to tomorrow 11:30", contactId: "c_sanjay", href: "/tasks" });
      }),
    () =>
      !has("c_mom") ? Promise.resolve() :
      inbound("c_mom", "Aur haan, aate hue mithai le aana 😄", async () => {
        addTask({ title: "Buy mithai for Sunday lunch", contactId: "c_mom", due: at(1, 19), priority: "low", source: "whatsapp", assignee: "me" });
        log({ kind: "task", text: "Family chat — added “Buy mithai” to your tasks", contactId: "c_mom", href: "/tasks" });
      }),
  ];

  // one-time: earlier builds stored rough / re-transcribed text; reload every real call's transcript from Agni
  if ((get().transcriptsV ?? 0) < 2 && agniReady().ok) {
    void (async () => {
      for (const c of get().calls.filter((x) => x.live && x.sessionId && (x.status === "completed" || x.status === "no_answer"))) {
        if (disposed) return;
        const tr = await agni.getTranscript(c.sessionId!).catch(() => null);
        if (tr?.length) patchCall(c.id, { transcript: tr });
      }
      if (!disposed) set({ transcriptsV: 2 });
    })();
  }

  // resume following live calls that were in flight when the server restarted
  for (const c of get().calls) {
    if (c.live && c.sessionId && c.status !== "completed" && c.status !== "no_answer") {
      const job = get().jobs.find((j) => j.callId === c.id);
      const kind: JobKind = c.purpose.startsWith("Schedule") ? "schedule" : "follow_up";
      const [slot] = freeSlots(1);
      void followCall(
        c.id,
        c.sessionId,
        { jobId: job?.id ?? "", contactId: c.contactId, kind, slotA: slot, slotB: slot, callStep: kind === "schedule" ? 2 : 1 },
        c.direction === "inbound" ? finishInboundCall : finishLiveCall,
      ).catch(() => {});
      if (c.direction === "inbound") following.add(c.sessionId);
    }
  }

  return {
    /** Stops this engine (dev hot reload): saves, stops timers/streams, tells browsers to reconnect. */
    dispose: () => {
      if (saveT) clearTimeout(saveT);
      saveNow();
      disposed = true;
      timers.forEach(clearInterval);
      stopWa?.();
      stopWa = null;
      emit({ type: "reconnect" });
      listeners.clear();
    },
    snapshot,
    subscribe: (l: (e: Event) => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    dispatch: (name: string, args: unknown[]) => {
      const fn = (actions as Record<string, (...a: unknown[]) => unknown>)[name];
      if (typeof fn !== "function") throw new Error(`unknown action ${name}`);
      return fn(...args);
    },
    syncWhatsApp,
    /** free meeting slots inside the owner's availability */
    freeSlots: (n: number) => freeSlots(n, 2, false),
    /** inbound WhatsApp from the webhook (deduped with the live stream by message id) */
    ingestWhatsApp: (m: wax.Inbound) => onInbound(m),
  };
}

// ---------------------------------------------------------------------------
function buildScript(kind: JobKind, f: string, hing: boolean, a: string, b: string, note?: string): TranscriptLine[] {
  const A = `${dayLabel(a).toLowerCase()} ${time(a)}`;
  const B = `${dayLabel(b).toLowerCase()} ${time(b)}`;
  if (kind === "follow_up") {
    return hing
      ? [
          { speaker: "sia", text: `Namaste ${f} ji, Sia bol rahi hoon, ${OWNER.first} ki assistant. Ek chhota follow-up tha.` },
          { speaker: "contact", text: "Haan ji, boliye." },
          { speaker: "sia", text: note ? `${note} — iska status kya hai?` : "Pichhli baat ka status jaanna tha." },
          { speaker: "contact", text: "Kaam chal raha hai, kal shaam 6 baje tak update de dunga." },
          { speaker: "sia", text: "Perfect, main note kar leti hoon. Dhanyavaad!" },
        ]
      : [
          { speaker: "sia", text: `Hi ${f}, this is Sia, ${OWNER.first}'s assistant. Quick follow-up — is now okay?` },
          { speaker: "contact", text: "Sure, go ahead." },
          { speaker: "sia", text: note ? `Checking in on: ${note}.` : "Checking in on where things stand." },
          { speaker: "contact", text: "It's in progress, you'll have an update by 6pm tomorrow." },
          { speaker: "sia", text: "Great, I'll note that. Thank you!" },
        ];
  }
  return hing
    ? [
        { speaker: "sia", text: `Namaste ${f} ji, Sia bol rahi hoon, ${OWNER.first} Singh ki assistant. Ek meeting fix karni thi${note ? ` — ${note}` : ""}.` },
        { speaker: "contact", text: "Haan ji, bataiye kab?" },
        { speaker: "sia", text: `${OWNER.first} ji ${A} free hain. Aapke liye chalega?` },
        { speaker: "contact", text: `Us time toh mushkil hai. ${B} ho sakta hai?` },
        { speaker: "sia", text: "Theek hai, main confirm karke aapko WhatsApp pe batati hoon." },
        { speaker: "contact", text: "Done, thank you Sia ji." },
      ]
    : [
        { speaker: "sia", text: `Hi ${f}, this is Sia calling on behalf of ${OWNER.name}. I'd like to set up a meeting${note ? ` about ${note}` : ""}.` },
        { speaker: "contact", text: "Sure, when were you thinking?" },
        { speaker: "sia", text: `${OWNER.first} is free ${A}. Does that work?` },
        { speaker: "contact", text: `That's tricky for me. Could we do ${B} instead?` },
        { speaker: "sia", text: "Noted — I'll confirm and WhatsApp you shortly." },
        { speaker: "contact", text: "Perfect, thanks." },
      ];
}

// One engine per server process (survives dev hot reloads). In development, editing a file in
// src/server or src/lib replaces the engine so new code takes effect without restarting `next dev`.
type Engine = ReturnType<typeof createEngine>;
const g = globalThis as unknown as { __siaEngine?: Engine; __siaStamp?: string; __siaChecked?: number };
const codeStamp = () => {
  if (process.env.NODE_ENV === "production") return "";
  try {
    const dirs = ["src/server", "src/lib"].map((d) => path.join(process.cwd(), d));
    return dirs.flatMap((d) => fs.readdirSync(d).map((f) => fs.statSync(path.join(d, f)).mtimeMs)).join(",");
  } catch {
    return "";
  }
};
export function engine(): Engine {
  const now = Date.now();
  if (g.__siaEngine && process.env.NODE_ENV !== "production" && now - (g.__siaChecked ?? 0) > 1500) {
    g.__siaChecked = now;
    const stamp = codeStamp();
    if (stamp && g.__siaStamp && stamp !== g.__siaStamp) {
      console.log("[sia] code changed: restarting Sia's engine");
      (g.__siaEngine as Partial<Engine>).dispose?.(); // engines from before this code existed have no dispose: restart once
      g.__siaEngine = undefined;
    }
  }
  if (!g.__siaEngine) {
    g.__siaEngine = createEngine();
    g.__siaStamp = codeStamp();
    g.__siaChecked = now;
  }
  return g.__siaEngine;
}
