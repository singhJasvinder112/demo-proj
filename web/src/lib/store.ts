"use client";

// The browser's copy of Sia's state. The server (src/server/engine.ts) owns
// the truth: every action is sent to /api/action and every change streams
// back over /api/stream, so all open tabs stay in sync and real calls /
// WhatsApp messages show up live.

import { create } from "zustand";
import type {
  Activity, Approval, AskChat, AskTurn, Autonomy, Call, Contact, Integrations, Job, Meeting, Message, Settings, Task, TaskStatus, Thread, Toast,
} from "./types";
import { uid } from "./utils";

export type JobKind = "schedule" | "follow_up" | "reminder";

interface Data {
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
  chats: AskChat[];
  integrations: Integrations;
}

interface State extends Data {
  ready: boolean;
  online: boolean;
  toasts: Toast[];

  reset: () => void;
  toast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: string) => void;
  toggleSia: () => void;
  updateSettings: (p: Partial<Settings>) => void;
  setAutonomy: (contactId: string, a: Autonomy) => void;
  addContact: (c: Pick<Contact, "name" | "phone"> & Partial<Contact>) => void;
  updateContact: (id: string, p: Partial<Contact>) => void;
  markRead: (threadId: string) => void;
  openChat: (contactId: string) => void;
  deleteContact: (id: string) => void;
  toggleTakeover: (threadId: string) => void;
  sendOwnerMessage: (threadId: string, text: string) => void;
  answerApproval: (id: string, optionId: string | null, customText?: string) => void;
  addTask: (t: Partial<Task> & { title: string }) => void;
  setTaskStatus: (id: string, s: TaskStatus) => void;
  deleteTask: (id: string) => void;
  startJob: (contactId: string, kind: JobKind, note?: string) => string | null;
  simulateIncoming: () => void;
  resyncCall: (callId: string) => void;
  saveChat: (id: string, turns: AskTurn[]) => void;
  deleteChat: (id: string) => void;
}

const empty: Data = {
  contacts: [], threads: [], messages: [], calls: [], meetings: [], approvals: [], tasks: [], activity: [], jobs: [],
  settings: {
    siaActive: true, quietStart: "21:00", quietEnd: "08:30", briefingTime: "08:00", digestTime: "19:30",
    maxCallsPerDay: 25, defaultAutonomy: "draft", signature: "", live: true,
    availability: { days: [1, 2, 3, 4, 5, 6], windows: [{ start: "11:00", end: "13:00" }], meetingMins: 60, bufferMins: 15, minNoticeHours: 24 },
  },
  scenarioIdx: 0,
  chats: [],
  integrations: { agni: { ready: false }, whatsapp: { ready: false, connected: false }, testPhone: { set: false, e164: null }, llm: false },
};

function act(name: string, ...args: unknown[]) {
  void fetch("/api/action", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, args }) })
    .then(async (r) => {
      if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error ?? r.statusText);
    })
    .catch((e) => useSia.getState().toast({ title: "Couldn't reach Sia's server", body: String(e?.message ?? e), tone: "info" }));
}

export const useSia = create<State>()((set, get) => ({
  ...empty,
  ready: false,
  online: false,
  toasts: [],

  toast: (t) => set((s) => ({ toasts: [...s.toasts, { ...t, id: uid("toast") }] })),
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  reset: () => act("reset"),
  toggleSia: () => act("toggleSia"),
  updateSettings: (p) => {
    set((s) => ({ settings: { ...s.settings, ...p } })); // optimistic, inputs stay snappy
    act("updateSettings", p);
  },
  setAutonomy: (cid, a) => act("setAutonomy", cid, a),
  addContact: (c) => act("addContact", c),
  updateContact: (id, p) => act("updateContact", id, p),
  openChat: (cid) => act("openChat", cid),
  deleteContact: (id) => act("deleteContact", id),
  markRead: (tid) => {
    if (!get().threads.find((t) => t.id === tid)?.unread) return;
    set((s) => ({ threads: s.threads.map((t) => (t.id === tid ? { ...t, unread: 0 } : t)) }));
    act("markRead", tid);
  },
  toggleTakeover: (tid) => act("toggleTakeover", tid),
  sendOwnerMessage: (tid, text) => act("sendOwnerMessage", tid, text),
  answerApproval: (id, opt, custom) => act("answerApproval", id, opt, custom),
  addTask: (t) => act("addTask", t),
  setTaskStatus: (id, st) => {
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, status: st } : t)) }));
    act("setTaskStatus", id, st);
  },
  deleteTask: (id) => {
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
    act("deleteTask", id);
  },
  startJob: (contactId, kind, note) => {
    if (!get().settings.siaActive) {
      get().toast({ title: "Sia is paused", body: "Resume Sia from the sidebar to run jobs.", tone: "info" });
      return null;
    }
    const id = uid("job");
    act("startJob", id, contactId, kind, note);
    return id;
  },
  simulateIncoming: () => act("simulateIncoming"),
  resyncCall: (id) => act("resyncCall", id),
  saveChat: (id, turns) => act("saveChat", id, turns),
  deleteChat: (id) => act("deleteChat", id),
}));

/** Loads the server state and keeps it live. Returns a stop function. */
export function connectSia(): () => void {
  let es: EventSource | null = null;
  let closed = false;
  const open = () => {
    es = new EventSource("/api/stream");
    es.onopen = () => useSia.setState({ online: true });
    es.onmessage = (m) => {
      const e = JSON.parse(m.data) as { type: "state"; data: Data } | { type: "toast"; toast: Toast } | { type: "reconnect" };
      if (e.type === "state") useSia.setState({ ...e.data, ready: true });
      else if (e.type === "toast") useSia.setState((s) => ({ toasts: [...s.toasts, e.toast] }));
      else if (e.type === "reconnect" && !closed) {
        // the server started a fresh engine (new code): reattach to it
        es?.close();
        setTimeout(open, 300);
      }
    };
    es.onerror = () => {
      useSia.setState({ online: false }); // EventSource retries on its own
    };
  };
  fetch("/api/state", { cache: "no-store" })
    .then((r) => r.json())
    .then((d: Data) => !closed && useSia.setState({ ...d, ready: true }))
    .catch(() => {});
  open();
  return () => {
    closed = true;
    es?.close();
  };
}
