"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, CalendarDays, CheckSquare, Cpu, MessageCircle, Phone, ShieldCheck, Sparkles } from "lucide-react";
import { useSia } from "@/lib/store";
import { localAnswer, type Answer, type Snapshot, type Source } from "@/lib/ask-engine";
import { OWNER } from "@/lib/utils";
import { Md, SiaMark } from "@/components/ui";

interface Turn {
  id: string;
  role: "user" | "sia";
  text: string;
  sources?: Source[];
  via?: "claude" | "local";
}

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

    // commands are executed locally (they change state); questions may go to OpenAI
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
            history: turns.map((t) => ({ role: t.role === "user" ? "user" : "assistant", content: t.text })),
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
    setTurns((t) => [...t, { id: crypto.randomUUID(), role: "sia", text, sources: local.sources, via }]);
    setThinking(false);
  }

  const empty = turns.length === 0;

  return (
    <div className="mx-auto flex h-[calc(100vh-4rem)] max-w-3xl flex-col lg:h-[calc(100vh-4rem)]">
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
            <div className="mt-8 grid w-full gap-2 sm:grid-cols-2">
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
              t.role === "user" ? (
                <div key={t.id} className="flex justify-end animate-fade-up">
                  <div className="max-w-[80%] rounded-3xl rounded-br-lg bg-ink-900 px-4 py-2.5 text-[14px] text-cream-50">{t.text}</div>
                </div>
              ) : (
                <div key={t.id} className="flex gap-3 animate-fade-up">
                  <SiaMark size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="rounded-3xl rounded-tl-lg border border-line bg-white px-5 py-4 shadow-soft">
                      <Md text={t.text} />
                    </div>
                    {(t.sources?.length || t.via === "claude") && (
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
                        {t.via === "claude" && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-ink-400">
                            <Cpu size={11} /> OpenAI
                          </span>
                        )}
                      </div>
                    )}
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
          <button
            type="submit"
            disabled={!input.trim() || thinking}
            className="grid h-10 w-10 place-items-center rounded-full bg-brand-500 text-white shadow-glow transition-all hover:bg-brand-600 disabled:bg-ink-300 disabled:shadow-none cursor-pointer"
          >
            <ArrowUp size={18} />
          </button>
        </form>
        <p className="mt-2 text-center text-[11px] text-ink-400">
          {llm ? "Answers by OpenAI, grounded in your data · commands run by Sia" : "Demo mode · answers from Sia's local memory engine (set OPENAI_API_KEY for AI answers)"}
        </p>
      </div>
    </div>
  );
}
