"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, CalendarDays, CheckSquare, MessageCircle, Mic, MicOff, Phone, PhoneOff, ShieldCheck, Sparkles, History, Plus, Trash2 } from "lucide-react";
import { useSia } from "@/lib/store";
import { localAnswer, type Answer, type Snapshot, type Source } from "@/lib/ask-engine";
import { OWNER, TZ, cn } from "@/lib/utils";
import { useAgniCall } from "@/lib/agnicall";
import { useVoiceCall, type VoiceLine, type VoiceState } from "@/lib/voice";
import { Waveform } from "@/components/LiveCall";
import { Md, SiaMark } from "@/components/ui";

interface Turn {
  id: string;
  role: "user" | "sia";
  text: string;
  sources?: Source[];
  via?: "claude" | "local";
  voice?: boolean;
  chip?: boolean;
}

const VOICE_LABEL: Record<VoiceState, string> = {
  idle: "",
  connecting: "Connecting to Sia…",
  listening: "Sun rahi hoon… bolo",
  thinking: "Soch rahi hoon…",
  speaking: "Sia bol rahi hai",
  error: "",
};

const SUGGESTIONS = [
  "Aaj kisse baat hui?",
  "Rahul ne kya kaha?",
  "Pending approvals kya hain?",
  "Kal ki meetings?",
  "Mere open tasks?",
  "Karan ki call ka summary",
  "Amit ko call karke meeting fix karo",
  "Aaj ka summary do",
];

const SRC_ICON = { whatsapp: MessageCircle, call: Phone, meeting: CalendarDays, task: CheckSquare, approval: ShieldCheck };

export function AskPage() {
  const store = useSia();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [llm, setLlm] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  // voice call: captions land in the same chat; placeholders keep the order right
  const onLine = (l: VoiceLine) =>
    setTurns((t) => {
      const i = t.findIndex((x) => x.id === l.id);
      if (i >= 0) return l.text ? t.map((x, j) => (j === i ? { ...x, text: l.text } : x)) : t;
      return [...t, { id: l.id, role: l.role, text: l.text, voice: true }];
    });
  const [pending, setPending] = useState<{ what: string; done: (ok: boolean) => void } | null>(null);
  const voice = useVoiceCall({
    confirm: (what) => new Promise<boolean>((done) => setPending({ what, done })),
    onLine,
    onAction: (a) => setTurns((t) => [...t, { id: crypto.randomUUID(), role: "sia", text: a, voice: true, chip: true }]),
  });
  useEffect(() => {
    if (!voice.live && pending) {
      pending.done(false);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPending(null);
    }
  }, [voice.live, pending]);
  const agniCall = useAgniCall({
    onLine,
    onEnded: (lines, replaceIds) => {
      const mapped = lines.map((l) => ({ id: crypto.randomUUID(), role: (l.speaker === "sia" ? "sia" : "user") as "sia" | "user", text: l.text, voice: true }));
      const swap = (t: Turn[]) => [...t.filter((x) => !replaceIds.includes(x.id)), ...mapped];
      if (agniChat.current === chatIdRef.current) setTurns(swap);
      else {
        // the owner moved to another chat meanwhile: file the transcript where the call happened
        const old = useSia.getState().chats.find((c) => c.id === agniChat.current);
        store.saveChat(agniChat.current, swap((old?.turns ?? []) as Turn[]) as never);
      }
    },
  });
  const av = agniCall.live ? agniCall : voice; // whichever call is running
  const anyLive = voice.live || agniCall.live;
  const voiceError = voice.error || agniCall.error;

  // chat sessions live on the server: open the latest once, save every change
  const [chatId, setChatId] = useState(() => crypto.randomUUID());
  const [showHistory, setShowHistory] = useState(false);
  const chatIdRef = useRef(chatId);
  const agniChat = useRef(chatId); // the chat an Agni call was started in
  useEffect(() => {
    chatIdRef.current = chatId;
  }, [chatId]);
  const hydrated = useRef(false);
  useEffect(() => {
    if (hydrated.current || !store.ready) return;
    hydrated.current = true;
    const latest = store.chats[0];
    if (latest) {
      /* eslint-disable react-hooks/set-state-in-effect */
      setChatId(latest.id);
      setTurns(latest.turns as Turn[]);
      /* eslint-enable react-hooks/set-state-in-effect */
    }
  }, [store.ready, store.chats]);
  useEffect(() => {
    if (!hydrated.current) return;
    const id = setTimeout(() => store.saveChat(chatId, turns.filter((t) => t.text.trim()) as never), 600);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turns, chatId]);

  const newChat = () => {
    if (voice.live) voice.stop();
    if (agniCall.live) agniCall.stop();
    if (turns.some((t) => t.text.trim())) store.saveChat(chatId, turns.filter((t) => t.text.trim()) as never);
    setChatId(crypto.randomUUID());
    setTurns([]);
    setInput("");
    setShowHistory(false);
  };
  const openChat = (id: string) => {
    const c = store.chats.find((x) => x.id === id);
    if (!c) return;
    if (voice.live) voice.stop();
    if (agniCall.live) agniCall.stop();
    setChatId(c.id);
    setTurns(c.turns as Turn[]);
    setShowHistory(false);
  };
  const removeChat = (id: string) => {
    store.deleteChat(id);
    if (id === chatId) {
      setChatId(crypto.randomUUID());
      setTurns([]);
    }
  };

  useEffect(() => {
    fetch("/api/ask")
      .then((r) => r.json())
      .then((d) => setLlm(Boolean(d.llm)))
      .catch(() => {});
  }, []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, thinking]);

  async function ask(q: string) {
    if (!q.trim() || thinking) return;
    setInput("");
    const userTurn: Turn = { id: crypto.randomUUID(), role: "user", text: q };
    setTurns((t) => [...t, userTurn]);
    setThinking(true);

    const snap: Snapshot = {
      contacts: store.contacts,
      threads: store.threads,
      messages: store.messages,
      calls: store.calls,
      meetings: store.meetings,
      approvals: store.approvals,
      tasks: store.tasks,
    };
    const local: Answer = localAnswer(q, snap);

    // with the AI model on, it answers and acts; otherwise the local engine does
    let text = local.text;
    let via: Turn["via"] = "local";
    let handled = false;
    if (llm) {
      // OpenAI understands the question and can act (send WhatsApp, start jobs, add tasks)
      try {
        const r = await fetch("/api/ask", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            question: q,
            snapshot: snap,
            history: turns.filter((t) => t.text && !t.chip).map((t) => ({ role: t.role === "user" ? "user" : "assistant", content: t.text })),
          }),
        });
        if (r.status === 200) {
          text = (await r.json()).answer || text;
          via = "claude";
          handled = true;
        }
      } catch {}
    }
    if (!handled) {
      if (local.command) store.startJob(local.command.contactId, local.command.kind, local.command.note);
      await new Promise((r) => setTimeout(r, local.command ? 500 : 650));
    }
    setTurns((t) => [...t, { id: crypto.randomUUID(), role: "sia", text, sources: via === "claude" ? undefined : local.sources, via }]);
    setThinking(false);
  }

  const empty = turns.length === 0;

  return (
    <div className="mx-auto flex h-[calc(100vh-4rem)] max-w-3xl flex-col lg:h-[calc(100vh-4rem)]">
      <div className="relative flex items-center justify-between gap-2 pb-2">
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-xs font-medium text-ink-700 shadow-soft hover:border-brand-300 cursor-pointer"
        >
          <History size={13} /> Chats{store.chats.length ? ` (${store.chats.length})` : ""}
        </button>
        <button
          type="button"
          onClick={newChat}
          className="inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-3.5 py-1.5 text-xs font-semibold text-cream-50 hover:bg-ink-800 cursor-pointer"
        >
          <Plus size={13} /> New chat
        </button>
        {showHistory && (
          <div className="absolute left-0 top-10 z-20 w-80 max-w-full overflow-hidden rounded-2xl border border-line bg-white shadow-lift">
            {store.chats.length === 0 ? (
              <p className="px-4 py-3 text-sm text-ink-500">No saved chats yet.</p>
            ) : (
              <ul className="scroll-thin max-h-72 overflow-y-auto py-1">
                {store.chats.map((c) => (
                  <li key={c.id} className={cn("group flex items-center gap-2 px-3 py-2 hover:bg-cream-100", c.id === chatId && "bg-brand-50")}>
                    <button type="button" onClick={() => openChat(c.id)} className="min-w-0 flex-1 text-left cursor-pointer">
                      <p className="truncate text-sm font-medium text-ink-900">{c.title}</p>
                      <p className="text-[11px] text-ink-500">{new Date(c.updatedAt).toLocaleString("en-IN", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {c.turns.length} messages</p>
                    </button>
                    <button type="button" onClick={() => removeChat(c.id)} aria-label="Delete chat" className="rounded-full p-1.5 text-ink-400 opacity-0 hover:bg-white hover:text-red-600 group-hover:opacity-100 cursor-pointer">
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto pb-6">
        {empty ? (
          <div className="flex min-h-full flex-col items-center justify-center pt-8 text-center">
            <SiaMark size={64} pulse />
            <h1 className="mt-6 font-display text-4xl font-semibold text-ink-950">
              Ask me anything, <span className="text-brand-600">{OWNER.first}</span>.
            </h1>
            <p className="mt-2 max-w-md text-sm text-ink-600">
              I remember every WhatsApp chat, call, meeting and promise. Ask in Hinglish or English — or give me a job and I&apos;ll get it done.
            </p>
            {llm && (
              <button
                onClick={() => voice.start()}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-glow transition-all hover:bg-brand-600 cursor-pointer"
              >
                <Mic size={16} /> Talk to Sia
              </button>
            )}
            <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((sug) => (
                <button
                  key={sug}
                  onClick={() => ask(sug)}
                  className="group flex items-center justify-between rounded-2xl border border-line bg-white px-4 py-3 text-left text-sm text-ink-800 shadow-soft transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lift cursor-pointer"
                >
                  {sug}
                  <Sparkles size={14} className="text-brand-300 transition-colors group-hover:text-brand-500" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-5 pt-2">
            {turns.map((t) =>
              t.chip ? (
                <div key={t.id} className="flex justify-center animate-fade-up">
                  <span className="rounded-full bg-brand-50 px-3 py-1 text-[11.5px] font-medium text-brand-700 ring-1 ring-brand-100">✓ {t.text}</span>
                </div>
              ) : t.role === "user" ? (
                <div key={t.id} className="flex justify-end animate-fade-up">
                  <div className="flex max-w-[80%] items-center gap-2 rounded-3xl rounded-br-lg bg-ink-900 px-4 py-2.5 text-[14px] text-cream-50">
                    {t.voice && <Mic size={13} className="shrink-0 text-brand-300" />}
                    {t.text || <span className="text-ink-400">…</span>}
                  </div>
                </div>
              ) : (
                <div key={t.id} className="flex gap-3 animate-fade-up">
                  <SiaMark size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="rounded-3xl rounded-tl-lg border border-line bg-white px-5 py-4 shadow-soft">
                      {t.text ? (
                        <Md text={t.text} />
                      ) : (
                        <span className="flex gap-1">
                          <span className="typing-dot h-2 w-2 rounded-full bg-brand-400" />
                          <span className="typing-dot h-2 w-2 rounded-full bg-brand-400" />
                          <span className="typing-dot h-2 w-2 rounded-full bg-brand-400" />
                        </span>
                      )}
                    </div>
                    {t.sources?.length ? (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-1">
                        {t.sources?.map((src, i) => {
                          const Icon = SRC_ICON[src.kind];
                          return (
                            <Link
                              key={i}
                              href={src.href}
                              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-[11.5px] font-medium text-ink-700 hover:border-brand-300 hover:text-brand-700"
                            >
                              <Icon size={11} className="text-brand-500" /> {src.label}
                            </Link>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                </div>
              ),
            )}
            {thinking && (
              <div className="flex gap-3">
                <SiaMark size={32} pulse />
                <div className="flex items-center gap-1 rounded-3xl rounded-tl-lg border border-line bg-white px-5 py-4">
                  <span className="typing-dot h-2 w-2 rounded-full bg-brand-400" />
                  <span className="typing-dot h-2 w-2 rounded-full bg-brand-400" />
                  <span className="typing-dot h-2 w-2 rounded-full bg-brand-400" />
                  <span className="ml-2 text-xs text-ink-500">Searching chats, calls & calendar…</span>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      <div className="sticky bottom-0 pb-2">
        {!empty && (
          <div className="scroll-thin mb-2 flex gap-1.5 overflow-x-auto pb-1">
            {SUGGESTIONS.slice(0, 6).map((sug) => (
              <button
                key={sug}
                onClick={() => ask(sug)}
                className="shrink-0 rounded-full border border-line bg-white px-3 py-1 text-xs text-ink-600 hover:border-brand-300 hover:text-brand-700 cursor-pointer"
              >
                {sug}
              </button>
            ))}
          </div>
        )}
        {pending && (
          <div className="mb-2 rounded-3xl border border-brand-300 bg-white px-4 py-3 shadow-lift">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-600">Sia wants to do this — confirm?</p>
            <p className="mt-1 text-sm text-ink-900">{pending.what}</p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => { pending.done(true); setPending(null); }} className="rounded-full bg-brand-500 px-4 py-1.5 text-sm font-semibold text-white hover:bg-brand-600 cursor-pointer">Confirm</button>
              <button type="button" onClick={() => { pending.done(false); setPending(null); }} className="rounded-full bg-cream-100 px-4 py-1.5 text-sm font-medium text-ink-700 hover:bg-cream-200 cursor-pointer">Cancel</button>
            </div>
          </div>
        )}
        {(anyLive || voiceError) && (
          <div className={cn("mb-2 flex items-center gap-3 rounded-3xl px-4 py-3 text-white shadow-lift", voiceError ? "bg-red-600" : "bg-ink-950")}>
            {voiceError ? (
              <p className="flex-1 text-sm">{voiceError}</p>
            ) : (
              <>
                <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-500">
                  {av.state === "speaking" && <span className="absolute inset-0 animate-pulse-ring rounded-full bg-brand-500" />}
                  <Phone size={16} className="relative" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{voice.live && voice.working ? "Sia is on it…" : VOICE_LABEL[av.state]}{agniCall.live ? " · Agni" : ""}</p>
                  <Waveform active={av.state === "speaking" || av.state === "listening"} bars={28} className="mt-1 text-brand-400" />
                </div>
                <button
                  type="button"
                  onClick={av.toggleMute}
                  aria-label={av.muted ? "Unmute microphone" : "Mute microphone"}
                  className={cn("grid h-10 w-10 place-items-center rounded-full cursor-pointer", av.muted ? "bg-white text-ink-900" : "bg-white/10 hover:bg-white/20")}
                >
                  {av.muted ? <MicOff size={16} /> : <Mic size={16} />}
                </button>
                <button type="button" onClick={av.stop} aria-label="End call" className="grid h-10 w-10 place-items-center rounded-full bg-red-500 hover:bg-red-600 cursor-pointer">
                  <PhoneOff size={16} />
                </button>
              </>
            )}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="flex items-end gap-2 rounded-3xl border border-line bg-white p-2 pl-5 shadow-lift focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-100"
        >
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                ask(input);
              }
            }}
            placeholder="Aaj Rahul se kya baat hui? · Neha ke liye kya pending hai? · Vikram ko reminder bhejo"
            className="max-h-32 min-h-10 flex-1 resize-none bg-transparent py-2.5 text-[14px] outline-none placeholder:text-ink-400"
          />
          {store.integrations.agni.web && !anyLive && (
            <button
              type="button"
              onClick={() => {
                agniChat.current = chatId;
                void agniCall.start();
              }}
              aria-label="Talk to Sia via Agni"
              title="Talk to Sia via Agni (phone-grade voice)"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink-900 text-cream-50 transition-colors hover:bg-ink-800 cursor-pointer"
            >
              <Phone size={17} />
            </button>
          )}
          {llm && !anyLive && (
            <button
              type="button"
              onClick={() => voice.start()}
              aria-label="Talk to Sia"
              title="Talk to Sia"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600 ring-1 ring-brand-200 transition-colors hover:bg-brand-100 cursor-pointer"
            >
              <Mic size={18} />
            </button>
          )}
          <button
            type="submit"
            disabled={!input.trim() || thinking}
            className="grid h-10 w-10 place-items-center rounded-full bg-brand-500 text-white shadow-glow transition-all hover:bg-brand-600 disabled:bg-ink-300 disabled:shadow-none cursor-pointer"
          >
            <ArrowUp size={18} />
          </button>
        </form>
        <p className="mt-2 text-center text-[11px] text-ink-400">
          {llm ? "Sia answers from your chats, calls and calendar · and gets things done" : "Basic mode · Sia answers from her local memory"}
        </p>
      </div>
    </div>
  );
}
