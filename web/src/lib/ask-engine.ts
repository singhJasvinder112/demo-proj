import type { JobKind } from "./store";
import type { Approval, Call, Contact, Meeting, Message, Task, Thread } from "./types";
import { dayLabel, duration, isToday, startOfDay, time, when } from "./utils";

export interface Source {
  label: string;
  href: string;
  kind: "whatsapp" | "call" | "meeting" | "task" | "approval";
}

export interface Answer {
  text: string;
  sources: Source[];
  command?: { contactId: string; kind: JobKind; note?: string };
}

export interface Snapshot {
  contacts: Contact[];
  threads: Thread[];
  messages: Message[];
  calls: Call[];
  meetings: Meeting[];
  approvals: Approval[];
  tasks: Task[];
}

const ALIASES: Record<string, string> = {
  mom: "c_mom",
  maa: "c_mom",
  mummy: "c_mom",
  mumma: "c_mom",
  ca: "c_vikram",
  accountant: "c_vikram",
  investor: "c_neha",
};

export function findContact(q: string, contacts: Contact[]): Contact | undefined {
  const s = q.toLowerCase();
  for (const [k, id] of Object.entries(ALIASES)) if (new RegExp(`\\b${k}\\b`).test(s)) return contacts.find((c) => c.id === id);
  return contacts.find((c) => {
    const [f, l] = c.name.toLowerCase().split(" ");
    return new RegExp(`\\b${f}\\b`).test(s) || (l && new RegExp(`\\b${l}\\b`).test(s)) || s.includes(c.company.toLowerCase());
  });
}

const QUESTION = /\b(kya|what|kab|when|kaun|kon|who|did|kitne|kitni|how|kaisa|kaisi|kaisi rahi|kyun|why|status|any|koi|summary|summarise|summarize|transcript|details|recap|report|update)\b|\?$/;

export function parseCommand(q: string, contacts: Contact[]): Answer["command"] | undefined {
  const s = q.toLowerCase().trim();
  const c = findContact(s, contacts);
  if (!c) return;
  const imperative = /\b(karo|kar do|kardo|karna|karke|kariye|please|pls|fix|schedule|set up|setup|book|arrange|remind|reminder|call|phone|ring|message|msg|whatsapp|ping|send|bhejo|bhej do|bhejna|follow ?up|bolo|bol do|batao|bata do|yaad|dilao|dila do)\b/.test(s);
  if (!imperative) return;
  // "Rahul ne call pe kya kaha" → question, not a command
  if (QUESTION.test(s) && !/\b(karo|kar do|kardo|kariye|please|pls|karke|bhejo|bhej do|bol do|bata do)\b/.test(s)) return;

  const noteMatch = s.match(/\b(?:about|regarding|ke baare mein|ke bare me|for|ki)\s+(.{3,60})$/);
  const note = noteMatch ? noteMatch[1].replace(/\b(karo|kar do|please)\b/g, "").trim() : undefined;

  if (/\b(meeting|milna|mil|fix|schedule|book|arrange|appointment|set up|setup)\b/.test(s)) return { contactId: c.id, kind: "schedule", note };
  if (/\b(remind|reminder|yaad|message|ping|whatsapp|msg|bolo|bol do|batao|bata do|bhejo|bhej do|send)\b/.test(s)) return { contactId: c.id, kind: "reminder", note };
  return { contactId: c.id, kind: "follow_up", note };
}

const name = (s: Snapshot, id?: string) => s.contacts.find((c) => c.id === id)?.name ?? "—";
const firstName = (s: Snapshot, id?: string) => name(s, id).split(" ")[0];
const threadContact = (s: Snapshot, threadId: string) => s.threads.find((t) => t.id === threadId)?.contactId;

export function localAnswer(qRaw: string, s: Snapshot): Answer {
  const q = qRaw.toLowerCase();
  const command = parseCommand(qRaw, s.contacts);
  if (command) {
    const c = s.contacts.find((x) => x.id === command.contactId)!;
    const what = {
      schedule: `call **${c.name}**, find a slot that works with your calendar and fix the meeting`,
      follow_up: `call **${c.name}** for a follow-up${command.note ? ` on “${command.note}”` : ""} and capture what they promise`,
      reminder: `send **${c.name}** a reminder on WhatsApp${command.note ? ` about “${command.note}”` : ""}`,
    }[command.kind];
    const policy =
      c.autonomy === "auto"
        ? "They're on **auto**, so I'll finish it end-to-end and tell you when it's done."
        : c.autonomy === "draft"
          ? "They're on **draft**, so I'll check with you before confirming anything."
          : "They're **notify-only**, so I'll ask you before anything goes out.";
    return {
      text: `On it ✅ I'll ${what}.\n\n${policy} Track it live on the dashboard.`,
      sources: [{ label: "Live jobs", href: "/", kind: "task" }],
      command,
    };
  }

  const contact = findContact(q, s.contacts);
  const today = /\b(aaj|today|abhi tak|so far)\b/.test(q);
  const tomorrow = /\b(kal|tomorrow)\b/.test(q);

  // ---- pending approvals
  const approvalAsk = /(approv|pending|decision|faisla|waiting on me|mera intezaar|need me|needs me|confirm karna)/.test(q);
  const personPending = contact ? s.approvals.filter((a) => a.status === "pending" && a.contactId === contact.id) : [];
  if (approvalAsk && (!contact || personPending.length)) {
    const pending = contact ? personPending : s.approvals.filter((a) => a.status === "pending");
    if (!pending.length) return { text: "Nothing waiting on you right now 🎉 All decisions are cleared.", sources: [] };
    return {
      text:
        `**${pending.length} decision${pending.length > 1 ? "s" : ""}** waiting on you:\n` +
        pending.map((a) => `- **${name(s, a.contactId)}** — ${a.question}`).join("\n") +
        `\n\nYou can answer them from Approvals, or reply on WhatsApp to the message I sent you.`,
      sources: pending.map((a) => ({ label: a.title, href: "/approvals", kind: "approval" as const })),
    };
  }

  // ---- who did I talk to today
  if (today && /(baat|talk|spoke|spoken|kisse|kis se|kis-kis|who|conversation|chat|calls?|hui)/.test(q) && !contact) {
    const msgs = s.messages.filter((m) => isToday(m.at));
    const calls = s.calls.filter((c) => isToday(c.startedAt));
    const byContact = new Map<string, { msgs: number; calls: Call[] }>();
    for (const m of msgs) {
      const cid = threadContact(s, m.threadId);
      if (!cid) continue;
      const e = byContact.get(cid) ?? { msgs: 0, calls: [] };
      e.msgs++;
      byContact.set(cid, e);
    }
    for (const c of calls) {
      const e = byContact.get(c.contactId) ?? { msgs: 0, calls: [] };
      e.calls.push(c);
      byContact.set(c.contactId, e);
    }
    const lines = [...byContact.entries()].map(([cid, e]) => {
      const t = s.threads.find((x) => x.contactId === cid);
      const bits = [e.msgs ? `${e.msgs} WhatsApp msg${e.msgs > 1 ? "s" : ""}` : "", e.calls.length ? `${e.calls.length} call${e.calls.length > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");
      return `- **${name(s, cid)}** (${bits}) — ${t?.summary || e.calls[0]?.summary || ""}`;
    });
    return {
      text: `Aaj **${byContact.size} logon** se baat hui — ${msgs.length} WhatsApp messages aur ${calls.length} calls:\n${lines.join("\n")}`,
      sources: [...byContact.keys()].slice(0, 6).map((cid) => ({ label: name(s, cid), href: `/inbox?c=${cid}`, kind: "whatsapp" as const })),
    };
  }

  // ---- meetings
  if (/(meeting|calendar|schedule|milna|appointment|agenda|free|busy)/.test(q) && !(contact && /(kya|what|said|kaha|bola)/.test(q))) {
    let list = s.meetings.filter((m) => m.status !== "cancelled" && new Date(m.end) >= startOfDay(new Date()));
    let label = "upcoming";
    if (today) {
      list = list.filter((m) => isToday(m.start));
      label = "today";
    } else if (tomorrow) {
      list = list.filter((m) => dayLabel(m.start) === "Tomorrow");
      label = "tomorrow";
    }
    if (contact) list = list.filter((m) => m.contactIds.includes(contact.id));
    list.sort((a, b) => +new Date(a.start) - +new Date(b.start));
    if (!list.length) return { text: `No ${label} meetings${contact ? ` with ${contact.name}` : ""}. Calendar is clear 🙌`, sources: [] };
    return {
      text:
        `Your **${label}** meetings${contact ? ` with ${contact.name}` : ""}:\n` +
        list
          .slice(0, 8)
          .map((m) => `- **${when(m.start)}** — ${m.title} · ${m.location}${m.status === "proposed" ? " _(proposed)_" : ""}`)
          .join("\n"),
      sources: list.slice(0, 4).map((m) => ({ label: m.title, href: "/meetings", kind: "meeting" as const })),
    };
  }

  // ---- tasks
  if (/(task|todo|to-do|kaam|pending work|follow.?ups?|promise|overdue)/.test(q)) {
    let list = s.tasks.filter((t) => t.status !== "done");
    if (contact) list = list.filter((t) => t.contactId === contact.id);
    if (!list.length) return { text: "No open tasks — sab clear hai ✅", sources: [] };
    const mine = list.filter((t) => t.assignee === "me");
    const theirs = list.filter((t) => t.assignee !== "me");
    const fmt = (t: Task) => `- ${t.priority === "high" ? "🔴 " : ""}**${t.title}**${t.due ? ` — due ${when(t.due)}` : ""}`;
    return {
      text:
        (mine.length ? `**On you (${mine.length}):**\n${mine.map(fmt).join("\n")}\n\n` : "") +
        (theirs.length ? `**Others / Sia tracking (${theirs.length}):**\n${theirs.map(fmt).join("\n")}` : ""),
      sources: [{ label: "Open tasks", href: "/tasks", kind: "task" }],
    };
  }

  // ---- about a specific person
  if (contact) {
    const t = s.threads.find((x) => x.contactId === contact.id);
    const msgs = s.messages.filter((m) => m.threadId === t?.id).sort((a, b) => +new Date(b.at) - +new Date(a.at));
    const calls = s.calls.filter((c) => c.contactId === contact.id).sort((a, b) => +new Date(b.startedAt) - +new Date(a.startedAt));
    const lastFromThem = msgs.filter((m) => m.from === "contact").slice(0, 3);
    const openTasks = s.tasks.filter((x) => x.contactId === contact.id && x.status !== "done");
    const pend = s.approvals.filter((a) => a.contactId === contact.id && a.status === "pending");
    const parts: string[] = [];
    parts.push(t?.summary ? `**${contact.name}** — ${t.summary}` : `**${contact.name}** (${contact.role}, ${contact.company})`);
    if (lastFromThem.length) parts.push(`**What ${contact.name.split(" ")[0]} said:**\n${lastFromThem.map((m) => `- “${m.text}” _(${when(m.at)})_`).join("\n")}`);
    if (calls[0]) {
      const c = calls[0];
      parts.push(`**Last call** (${when(c.startedAt)}${c.durationSec ? `, ${duration(c.durationSec)}` : ""}): ${c.summary}`);
    }
    if (pend.length) parts.push(`⏳ **Waiting on you:** ${pend.map((a) => a.title).join("; ")}`);
    if (openTasks.length) parts.push(`**Open tasks:** ${openTasks.map((x) => x.title).join("; ")}`);
    return {
      text: parts.join("\n\n"),
      sources: [
        ...(t ? [{ label: `WhatsApp · ${contact.name}`, href: `/inbox?c=${contact.id}`, kind: "whatsapp" as const }] : []),
        ...calls.slice(0, 2).map((c) => ({ label: `Call · ${dayLabel(c.startedAt)} ${time(c.startedAt)}`, href: `/calls?id=${c.id}`, kind: "call" as const })),
      ],
    };
  }

  // ---- calls
  if (/\b(calls?|phone|dial)\b/.test(q)) {
    let list = [...s.calls].sort((a, b) => +new Date(b.startedAt) - +new Date(a.startedAt));
    if (today) list = list.filter((c) => isToday(c.startedAt));
    return {
      text: `${today ? "Today's" : "Recent"} calls (${list.length}):\n` + list.map((c) => `- **${name(s, c.contactId)}** · ${c.direction} · ${c.outcome} — ${c.summary}`).join("\n"),
      sources: list.slice(0, 4).map((c) => ({ label: `Call · ${firstName(s, c.contactId)}`, href: `/calls?id=${c.id}`, kind: "call" as const })),
    };
  }

  // ---- briefing / summary of the day
  if (/(brief|summary|summar|digest|update|kya hua|what happened|overview|din kaisa)/.test(q)) {
    const pending = s.approvals.filter((a) => a.status === "pending");
    const todayMeet = s.meetings.filter((m) => isToday(m.start) && m.status !== "cancelled" && new Date(m.end) > new Date());
    const due = s.tasks.filter((t) => t.status !== "done" && t.assignee === "me" && t.due && new Date(t.due) < new Date(Date.now() + 86400000));
    const callsToday = s.calls.filter((c) => isToday(c.startedAt));
    return {
      text:
        `Here's your day so far:\n` +
        `- 📞 **${callsToday.length} calls** handled by Sia\n` +
        `- 💬 **${s.messages.filter((m) => isToday(m.at)).length} WhatsApp messages** across ${new Set(s.messages.filter((m) => isToday(m.at)).map((m) => m.threadId)).size} chats\n` +
        `- ⏳ **${pending.length} decisions** waiting: ${pending.map((a) => firstName(s, a.contactId)).join(", ") || "none"}\n` +
        `- 📅 **Still today:** ${todayMeet.map((m) => `${m.title} at ${time(m.start)}`).join(", ") || "nothing else"}\n` +
        `- ✅ **Due in 24h:** ${due.map((t) => t.title).join("; ") || "nothing"}`,
      sources: [
        { label: "Approvals", href: "/approvals", kind: "approval" },
        { label: "Meetings", href: "/meetings", kind: "meeting" },
      ],
    };
  }

  // ---- fallback: keyword search across messages + transcripts
  const words = q.split(/[^a-z0-9₹]+/).filter((w) => w.length >= 3 && !["what", "kya", "about", "baare", "mein", "with", "tell", "batao", "kaha", "the", "and", "hai", "hui", "kis", "kon", "aur", "for"].includes(w));
  const hits: { text: string; src: Source }[] = [];
  for (const m of s.messages) {
    if (words.some((w) => m.text.toLowerCase().includes(w))) {
      const cid = threadContact(s, m.threadId);
      hits.push({ text: `- **${m.from === "contact" ? name(s, cid) : m.from === "sia" ? "Sia" : "You"}** → ${name(s, cid)}: “${m.text}” _(${when(m.at)})_`, src: { label: `WhatsApp · ${firstName(s, cid)}`, href: `/inbox?c=${cid}`, kind: "whatsapp" } });
    }
  }
  for (const c of s.calls) {
    if (words.some((w) => c.summary.toLowerCase().includes(w) || c.transcript.some((l) => l.text.toLowerCase().includes(w)))) {
      hits.push({ text: `- **Call with ${name(s, c.contactId)}** (${when(c.startedAt)}): ${c.summary}`, src: { label: `Call · ${firstName(s, c.contactId)}`, href: `/calls?id=${c.id}`, kind: "call" } });
    }
  }
  for (const c of s.contacts) {
    const fact = c.facts.find((f) => words.some((w) => f.toLowerCase().includes(w)));
    if (fact) hits.push({ text: `- **${c.name}** (${c.role}, ${c.company}): ${fact}`, src: { label: `WhatsApp · ${c.name.split(" ")[0]}`, href: `/inbox?c=${c.id}`, kind: "whatsapp" } });
  }
  if (hits.length) {
    return {
      text: `I found **${hits.length} match${hits.length > 1 ? "es" : ""}** in your chats and calls:\n${hits.slice(0, 6).map((h) => h.text).join("\n")}`,
      sources: hits.slice(0, 4).map((h) => h.src),
    };
  }
  return {
    text:
      "Hmm, I couldn't find that in your chats, calls or calendar. Try asking:\n- “Aaj kisse baat hui?”\n- “Rahul ne kya kaha?”\n- “Pending approvals?”\n- “Kal ki meetings?”\n- “Amit ko call karke meeting fix karo”",
    sources: [],
  };
}
