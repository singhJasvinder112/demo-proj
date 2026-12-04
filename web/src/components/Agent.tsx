"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Check, CheckCircle2, Loader2, MessageCircle, Phone, Send, Sparkles, Wand2 } from "lucide-react";
import { useSia, type JobKind } from "@/lib/store";
import type { Approval, Job } from "@/lib/types";
import { ago, cn } from "@/lib/utils";
import { parseCommand } from "@/lib/ask-engine";
import { Avatar, Badge, Button } from "./ui";

export function ApprovalCard({ a, compact }: { a: Approval; compact?: boolean }) {
  const contact = useSia((s) => s.contacts.find((c) => c.id === a.contactId));
  const answer = useSia((s) => s.answerApproval);
  const [custom, setCustom] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const answered = a.status === "answered";

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border bg-white transition-all",
        answered ? "border-line opacity-80" : "border-brand-200 shadow-soft hover:shadow-lift",
      )}
    >
      {!answered && <div className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-brand-400 to-brand-600" />}
      <div className={cn("p-4", compact ? "pl-5" : "p-5 pl-6")}>
        <div className="flex items-start gap-3">
          <Avatar contact={contact} size={compact ? 34 : 40} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-display text-[15px] font-semibold text-ink-900">{a.title}</p>
              <Badge tone={a.source === "call" ? "blue" : "green"}>
                {a.source === "call" ? <Phone size={10} /> : <MessageCircle size={10} />}
                {a.source === "call" ? "From call" : "WhatsApp"}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-ink-500">
              {contact?.name} · {a.context} · {ago(a.createdAt)}
            </p>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-700">{a.question}</p>
            {a.draft && (
              <div className="mt-3 rounded-xl border border-dashed border-brand-300 bg-brand-50/60 p-3">
                <p className="mb-1 flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider text-brand-700">
                  <Wand2 size={11} /> Sia&apos;s draft
                </p>
                <p className="text-[13px] leading-relaxed text-ink-800">{a.draft}</p>
              </div>
            )}

            {answered ? (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 size={13} /> You chose: {a.answer} · Sia handled the rest
              </p>
            ) : (
              <>
                <div className="mt-3.5 flex flex-wrap gap-2">
                  {a.options.map((o) => (
                    <Button key={o.id} size="sm" variant={o.primary ? "primary" : "secondary"} onClick={() => answer(a.id, o.id)}>
                      {o.primary && <Check size={13} />}
                      {o.label}
                    </Button>
                  ))}
                  <Button size="sm" variant="ghost" onClick={() => setShowCustom((v) => !v)}>
                    Reply in my words
                  </Button>
                </div>
                {showCustom && (
                  <form
                    className="mt-2.5 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (custom.trim()) answer(a.id, null, custom.trim());
                    }}
                  >
                    <input
                      autoFocus
                      value={custom}
                      onChange={(e) => setCustom(e.target.value)}
                      placeholder={`Tell Sia what to say to ${contact?.name.split(" ")[0]}…`}
                      className="h-9 flex-1 rounded-xl border border-line bg-cream-50 px-3 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                    />
                    <Button size="sm" variant="dark" type="submit">
                      <Send size={13} /> Relay
                    </Button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function JobCard({ job }: { job: Job }) {
  const contact = useSia((s) => s.contacts.find((c) => c.id === job.contactId));
  const call = useSia((s) => s.calls.find((c) => c.id === job.callId));
  return (
    <div className="animate-fade-up rounded-2xl border border-line bg-white p-4 shadow-soft">
      <div className="flex items-center gap-3">
        <Avatar contact={contact} size={32} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink-900">{job.title}</p>
          <p className="text-[11px] text-ink-500">Started {ago(job.createdAt)}</p>
        </div>
        {job.status === "running" && (
          <Badge tone="brand">
            <Loader2 size={10} className="animate-spin" /> Working
          </Badge>
        )}
        {job.status === "waiting_owner" && (
          <Link href="/approvals">
            <Badge tone="amber" dot>
              Needs you
            </Badge>
          </Link>
        )}
        {job.status === "done" && (
          <Badge tone="green">
            <Check size={10} /> Done
          </Badge>
        )}
      </div>
      <ol className="mt-3.5 flex items-center gap-1">
        {job.steps.map((st, i) => (
          <li key={i} className="flex flex-1 flex-col gap-1.5">
            <span
              className={cn(
                "h-1.5 rounded-full transition-colors duration-500",
                st.status === "done" ? "bg-brand-500" : st.status === "active" ? "bg-brand-300 animate-pulse" : "bg-cream-200",
              )}
            />
            <span className={cn("text-[10.5px] leading-tight", st.status === "pending" ? "text-ink-400" : "text-ink-700 font-medium")}>{st.label}</span>
          </li>
        ))}
      </ol>
      {call && (
        <Link href={`/calls?id=${call.id}`} className="mt-3 flex items-center justify-between rounded-xl bg-cream-100 px-3 py-2 text-xs text-ink-700 hover:bg-cream-200">
          <span className="flex items-center gap-2">
            <Phone size={12} className="text-brand-600" />
            {call.status === "completed" || call.status === "no_answer" ? call.outcome : call.status === "queued" ? "Dialling…" : call.status === "ringing" ? "Ringing…" : `On call · ${call.transcript.length} lines`}
          </span>
          <ArrowUpRight size={13} />
        </Link>
      )}
    </div>
  );
}

const KINDS: { id: JobKind; label: string; icon: typeof Phone }[] = [
  { id: "schedule", label: "Fix a meeting", icon: Sparkles },
  { id: "follow_up", label: "Follow-up call", icon: Phone },
  { id: "reminder", label: "WhatsApp reminder", icon: MessageCircle },
];

export function GiveJob({ onStarted }: { onStarted?: () => void }) {
  const contacts = useSia((s) => s.contacts);
  const start = useSia((s) => s.startJob);
  const toast = useSia((s) => s.toast);
  const [text, setText] = useState("");
  const [contactId, setContactId] = useState("c_amit");
  const [kind, setKind] = useState<JobKind>("schedule");

  const submitText = () => {
    const cmd = parseCommand(text, contacts);
    if (!cmd) {
      toast({ title: "Couldn't tell who or what", body: "Try: “Amit ko call karke meeting fix karo” or pick below.", tone: "info" });
      return;
    }
    if (start(cmd.contactId, cmd.kind, cmd.note)) {
      setText("");
      onStarted?.();
    }
  };

  return (
    <div className="rounded-2xl border border-line bg-white p-4 shadow-soft">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitText();
        }}
        className="flex items-center gap-2 rounded-xl border border-line bg-cream-50 p-1.5 pl-3 focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-100"
      >
        <Sparkles size={16} className="shrink-0 text-brand-500" />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="“Rahul ko call karke next week meeting fix karo”"
          className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-400"
        />
        <Button type="submit" variant="primary" size="sm" disabled={!text.trim()} className="shrink-0 whitespace-nowrap">
          Give to Sia
        </Button>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs text-ink-500">or quick job:</span>
        <select
          value={contactId}
          onChange={(e) => setContactId(e.target.value)}
          className="h-8 rounded-lg border border-line bg-white px-2 text-xs text-ink-800 outline-none focus:border-brand-400"
        >
          {contacts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap rounded-lg bg-cream-100 p-0.5">
          {KINDS.map((k) => (
            <button
              key={k.id}
              onClick={() => setKind(k.id)}
              className={cn(
                "flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                kind === k.id ? "bg-white text-ink-900 shadow-sm" : "text-ink-500 hover:text-ink-800",
              )}
            >
              <k.icon size={11} />
              {k.label}
            </button>
          ))}
        </div>
        <Button
          size="sm"
          variant="dark"
          onClick={() => {
            if (start(contactId, kind)) onStarted?.();
          }}
        >
          Start
        </Button>
      </div>
    </div>
  );
}
