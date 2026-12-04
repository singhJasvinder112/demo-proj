"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Hand, MessageCircle, MessageSquarePlus, Phone, Search, Send, Sparkles, UserPlus, Zap } from "lucide-react";
import { useSia } from "@/lib/store";
import { ago, cn, dayLabel, time, uid } from "@/lib/utils";
import { AUTONOMY, Avatar, AutonomyBadge, Badge, Button, Card, Empty } from "@/components/ui";

export function InboxPage() {
  return (
    <Suspense>
      <Inbox />
    </Suspense>
  );
}

function Inbox() {
  const params = useSearchParams();
  const router = useRouter();
  const s = useSia();
  const [q, setQ] = useState("");

  const threads = useMemo(() => {
    const last = (tid: string) => s.messages.filter((m) => m.threadId === tid).sort((a, b) => +new Date(b.at) - +new Date(a.at))[0];
    return s.threads
      .map((t) => ({ t, last: last(t.id), c: s.contacts.find((c) => c.id === t.contactId)! }))
      .filter((x) => x.last && (!q || x.c.name.toLowerCase().includes(q.toLowerCase()) || x.last.text.toLowerCase().includes(q.toLowerCase())))
      .sort((a, b) => +new Date(b.last.at) - +new Date(a.last.at));
  }, [s.threads, s.messages, s.contacts, q]);

  // people you can start a new chat with: contacts without a chat yet, or a brand-new number
  const ql = q.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, "");
  const withChat = new Set(threads.map((x) => x.c.id));
  const others = ql
    ? s.contacts.filter(
        (c) =>
          !withChat.has(c.id) &&
          (`${c.name} ${c.company}`.toLowerCase().includes(ql) || (qDigits.length >= 3 && c.phone.replace(/\D/g, "").includes(qDigits))),
      )
    : [];
  const phoneKnown = s.contacts.some((c) => qDigits.length >= 10 && c.phone.replace(/\D/g, "").endsWith(qDigits.slice(-10)));
  const newNumber = qDigits.length >= 10 && !phoneKnown ? q.trim() : null;
  const [newName, setNewName] = useState("");

  const startWith = (cid: string) => {
    s.openChat(cid);
    setQ("");
    router.replace(`/inbox?c=${cid}`);
  };
  const startNew = () => {
    if (!newNumber) return;
    const id = uid("c");
    s.addContact({ id, name: newName.trim() || newNumber, phone: newNumber });
    setTimeout(() => startWith(id), 300);
    setNewName("");
  };

  const selectedCid = params.get("c") ?? threads[0]?.c.id;
  const sel = s.threads.find((t) => t.contactId === selectedCid);
  const contact = s.contacts.find((c) => c.id === selectedCid);

  useEffect(() => {
    if (sel?.unread) s.markRead(sel.id);
  }, [sel?.id, sel?.unread]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">WhatsApp · via WhatsAppX</p>
          <h1 className="font-display text-3xl font-semibold text-ink-950">Inbox</h1>
        </div>
        <Button variant="primary" onClick={() => s.simulateIncoming()}>
          <Zap size={15} /> Simulate incoming message
        </Button>
      </div>

      <Card className="grid h-[calc(100vh-11rem)] min-h-[560px] overflow-hidden lg:grid-cols-[300px_1fr] xl:grid-cols-[300px_1fr_290px]">
        {/* list */}
        <div className="flex min-h-0 flex-col border-r border-line">
          <div className="p-3">
            <div className="flex items-center gap-2 rounded-xl bg-cream-100 px-3">
              <Search size={14} className="text-ink-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats, contacts or type a number" className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none" />
            </div>
          </div>
          <ul className="scroll-thin flex-1 overflow-y-auto px-2 pb-2">
            {ql && threads.length > 0 && <li className="px-2.5 pt-1 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-ink-400">Chats</li>}
            {threads.map(({ t, last, c }) => (
              <li key={t.id}>
                <button
                  onClick={() => router.replace(`/inbox?c=${c.id}`)}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors cursor-pointer",
                    c.id === selectedCid ? "bg-brand-50" : "hover:bg-cream-100",
                  )}
                >
                  <Avatar contact={c} size={38} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[13.5px] font-semibold text-ink-900">{c.name}</p>
                      <span className="shrink-0 text-[10.5px] text-ink-400">{ago(last.at)}</span>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-ink-500">
                      {t.typing ? (
                        <span className="font-medium text-brand-600">Sia is typing…</span>
                      ) : (
                        <>
                          {last.from === "sia" && <Sparkles size={10} className="shrink-0 text-brand-500" />}
                          {last.from === "owner" && <span className="shrink-0 font-medium">You:</span>}
                          <span className="truncate">{last.text}</span>
                        </>
                      )}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <AutonomyBadge a={c.autonomy} />
                      {t.ownerTookOver && <Badge tone="ink">You</Badge>}
                    </div>
                  </div>
                  {t.unread > 0 && <span className="mt-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white">{t.unread}</span>}
                </button>
              </li>
            ))}
            {others.length > 0 && <li className="px-2.5 pt-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-ink-400">Contacts</li>}
            {others.map((c) => (
              <li key={c.id}>
                <button onClick={() => startWith(c.id)} className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left hover:bg-cream-100 cursor-pointer">
                  <Avatar contact={c} size={38} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold text-ink-900">{c.name}</p>
                    <p className="truncate text-xs text-ink-500">{[c.company, c.phone].filter(Boolean).join(" · ")}</p>
                  </div>
                  <MessageSquarePlus size={15} className="shrink-0 text-brand-500" />
                </button>
              </li>
            ))}
            {newNumber && (
              <li className="mt-2 rounded-xl border border-dashed border-brand-300 bg-brand-50/60 p-3">
                <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-900">
                  <UserPlus size={14} className="text-brand-600" /> New chat with {newNumber}
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    startNew();
                  }}
                  className="mt-2 flex gap-1.5"
                >
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Name (optional)"
                    className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-white px-2 text-xs outline-none focus:border-brand-400"
                  />
                  <Button type="submit" size="sm" variant="primary">
                    Start chat
                  </Button>
                </form>
              </li>
            )}
            {ql && !threads.length && !others.length && !newNumber && (
              <li className="px-3 py-6 text-center text-xs text-ink-400">No one found. Type a full 10-digit number to start a new chat.</li>
            )}
          </ul>
        </div>

        {/* conversation */}
        {sel && contact ? (
          <Conversation threadId={sel.id} />
        ) : (
          <Empty icon={<MessageCircle size={20} />} title={contact ? "Opening chat…" : "Pick a chat"} />
        )}

        {/* context */}
        {sel && contact && (
          <div className="scroll-thin hidden min-h-0 overflow-y-auto border-l border-line bg-cream-50/60 p-5 xl:block">
            <div className="flex flex-col items-center text-center">
              <Avatar contact={contact} size={64} />
              <p className="mt-3 font-display text-lg font-semibold text-ink-900">{contact.name}</p>
              {(contact.role || contact.company) && <p className="text-xs text-ink-500">{[contact.role, contact.company].filter(Boolean).join(" · ")}</p>}
              <p className="mt-1 text-xs text-ink-400">{contact.phone}</p>
            </div>
            <div className="mt-5 rounded-2xl border border-brand-200 bg-white p-3.5">
              <p className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-brand-600">
                <Sparkles size={11} /> Sia&apos;s summary
              </p>
              <p className="text-[13px] leading-relaxed text-ink-700">{sel.summary || "New conversation."}</p>
            </div>
            <div className="mt-4">
              <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-ink-500">How Sia handles {contact.name.split(" ")[0]}</p>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-cream-100 p-1">
                {(["auto", "draft", "never"] as const).map((a) => (
                  <button
                    key={a}
                    onClick={() => s.setAutonomy(contact.id, a)}
                    className={cn(
                      "rounded-lg py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer",
                      contact.autonomy === a ? "bg-white text-ink-900 shadow-sm" : "text-ink-500 hover:text-ink-800",
                    )}
                  >
                    {AUTONOMY[a].short}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-ink-500">{AUTONOMY[contact.autonomy].desc}</p>
            </div>
            <div className="mt-4">
              <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-ink-500">What Sia remembers</p>
              <ul className="space-y-1.5">
                {contact.facts.map((f) => (
                  <li key={f} className="flex gap-2 text-[12.5px] text-ink-700">
                    <span className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
            <RelatedFor cid={contact.id} />
          </div>
        )}
      </Card>
    </div>
  );
}

function RelatedFor({ cid }: { cid: string }) {
  const allMeetings = useSia((s) => s.meetings);
  const allCalls = useSia((s) => s.calls);
  const allTasks = useSia((s) => s.tasks);
  const meetings = allMeetings.filter((m) => m.contactIds.includes(cid) && m.status !== "cancelled" && new Date(m.end) > new Date());
  const calls = allCalls.filter((c) => c.contactId === cid);
  const tasks = allTasks.filter((t) => t.contactId === cid && t.status !== "done");
  return (
    <div className="mt-4 space-y-2">
      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-500">Linked</p>
      {meetings.map((m) => (
        <Link key={m.id} href="/meetings" className="flex items-center gap-2 rounded-xl bg-white p-2.5 text-xs ring-1 ring-line hover:ring-brand-300">
          <CalendarDays size={13} className="text-brand-500" />
          <span className="flex-1 truncate font-medium text-ink-800">{m.title}</span>
          <span className="text-ink-400">{dayLabel(m.start)}</span>
        </Link>
      ))}
      {calls.map((c) => (
        <Link key={c.id} href={`/calls?id=${c.id}`} className="flex items-center gap-2 rounded-xl bg-white p-2.5 text-xs ring-1 ring-line hover:ring-brand-300">
          <Phone size={13} className="text-brand-500" />
          <span className="flex-1 truncate font-medium text-ink-800">{c.purpose}</span>
          <span className="text-ink-400">{dayLabel(c.startedAt)}</span>
        </Link>
      ))}
      {tasks.map((t) => (
        <Link key={t.id} href="/tasks" className="flex items-center gap-2 rounded-xl bg-white p-2.5 text-xs ring-1 ring-line hover:ring-brand-300">
          <span className="h-3 w-3 rounded border-2 border-brand-400" />
          <span className="flex-1 truncate font-medium text-ink-800">{t.title}</span>
        </Link>
      ))}
      {!meetings.length && !calls.length && !tasks.length && <p className="text-xs text-ink-400">Nothing linked yet.</p>}
    </div>
  );
}

function Conversation({ threadId }: { threadId: string }) {
  const s = useSia();
  const t = s.threads.find((x) => x.id === threadId)!;
  const contact = s.contacts.find((c) => c.id === t.contactId)!;
  const msgs = s.messages.filter((m) => m.threadId === threadId).sort((a, b) => +new Date(a.at) - +new Date(b.at));
  const [text, setText] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: "smooth" });
  }, [msgs.length, t.typing, threadId]);

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b border-line px-5 py-3">
        <Avatar contact={contact} size={38} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink-900">{contact.name}</p>
          <p className="text-xs text-ink-500">
            {t.ownerTookOver ? "You're handling this chat" : contact.autonomy === "never" ? "Sia is watching · notify only" : "Sia is handling this chat"}
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => s.startJob(contact.id, "follow_up")}>
          <Phone size={13} /> Sia, call {contact.name.split(" ")[0]}
        </Button>
        <Button size="sm" variant={t.ownerTookOver ? "dark" : "secondary"} onClick={() => s.toggleTakeover(t.id)}>
          <Hand size={13} /> {t.ownerTookOver ? "Hand back to Sia" : "I'll take over"}
        </Button>
      </div>

      <div ref={ref} className="scroll-thin flex-1 space-y-2 overflow-y-auto bg-[#faf5ee] px-5 py-4" style={{ backgroundImage: "radial-gradient(rgb(178 66 10 / 0.05) 1px, transparent 1px)", backgroundSize: "16px 16px" }}>
        {msgs.map((m, i) => {
          const d = dayLabel(m.at);
          const showDay = i === 0 || dayLabel(msgs[i - 1].at) !== d;
          return (
            <div key={m.id}>
              {showDay && (
                <div className="my-3 flex justify-center">
                  <span className="rounded-full bg-white px-3 py-0.5 text-[11px] font-medium text-ink-500 shadow-sm">{d}</span>
                </div>
              )}
              <div className={cn("flex animate-fade-up", m.from === "contact" ? "justify-start" : "justify-end")}>
                <div
                  className={cn(
                    "max-w-[75%] rounded-2xl px-3.5 py-2 text-[13.5px] leading-relaxed shadow-sm",
                    m.from === "contact" && "rounded-bl-md bg-white text-ink-800",
                    m.from === "sia" && "rounded-br-md bg-gradient-to-br from-brand-500 to-brand-600 text-white",
                    m.from === "owner" && "rounded-br-md bg-ink-900 text-cream-50",
                  )}
                >
                  {m.from !== "contact" && (
                    <p className={cn("mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider", m.from === "sia" ? "text-brand-100" : "text-ink-400")}>
                      {m.from === "sia" ? (
                        <>
                          <Sparkles size={9} /> Sia
                        </>
                      ) : (
                        "You"
                      )}
                    </p>
                  )}
                  {m.text}
                  <p className={cn("mt-1 text-right text-[10px]", m.from === "contact" ? "text-ink-400" : "text-white/60")}>
                    {time(m.at)}
                    {m.delivery === "sent" && <span title="Sent on WhatsApp"> · ✓ WhatsApp</span>}
                    {m.delivery === "failed" && <span title="Not delivered"> · ⚠ not sent</span>}
                  </p>
                </div>
              </div>
              {m.note && (
                <p className={cn("mt-1 text-[10.5px] font-medium text-brand-700", m.from === "contact" ? "text-left" : "text-right")}>↳ {m.note}</p>
              )}
            </div>
          );
        })}
        {t.typing && (
          <div className="flex justify-end">
            <div className="flex items-center gap-1 rounded-2xl rounded-br-md bg-brand-100 px-3.5 py-2.5">
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-600" />
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-600" />
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-600" />
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          s.sendOwnerMessage(threadId, text.trim());
          setText("");
        }}
        className="flex items-center gap-2 border-t border-line bg-white p-3"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Message ${contact.name.split(" ")[0]} as yourself…`}
          className="h-10 flex-1 rounded-xl border border-line bg-cream-50 px-4 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
        />
        <Button variant="dark" type="submit" disabled={!text.trim()}>
          <Send size={14} /> Send
        </Button>
      </form>
    </div>
  );
}
