"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { FileText, Pause, Phone, RefreshCw, PhoneIncoming, PhoneMissed, PhoneOutgoing, Play, Sparkles, Target } from "lucide-react";
import { useSia } from "@/lib/store";
import type { Call } from "@/lib/types";
import { cn, dayLabel, duration, time } from "@/lib/utils";
import { Avatar, Badge, Button, Card, CardHeader, Empty, PageHeader } from "@/components/ui";
import { LiveTranscript, Waveform } from "@/components/LiveCall";

export function CallsPage() {
  return (
    <Suspense>
      <Calls />
    </Suspense>
  );
}

const statusBadge = (c: Call) => {
  if (c.status === "queued") return <Badge tone="amber" dot>Dialling</Badge>;
  if (c.status === "ringing") return <Badge tone="amber" dot>Ringing</Badge>;
  if (c.status === "in_progress") return <Badge tone="brand" dot>Live</Badge>;
  if (c.status === "no_answer") return <Badge tone="red">No answer</Badge>;
  return <Badge tone={c.outcome.includes("decision") ? "amber" : "green"}>{c.outcome}</Badge>;
};

function Calls() {
  const params = useSearchParams();
  const router = useRouter();
  const calls = useSia((s) => s.calls);
  const contacts = useSia((s) => s.contacts);
  const start = useSia((s) => s.startJob);
  const [who, setWho] = useState("c_rahul");
  const sorted = [...calls].sort((a, b) => +new Date(b.startedAt) - +new Date(a.startedAt));
  const selId = params.get("id") ?? sorted[0]?.id;
  const sel = calls.find((c) => c.id === selId);
  const totalMin = Math.round(calls.reduce((n, c) => n + c.durationSec, 0) / 60);

  return (
    <div>
      <PageHeader
        eyebrow="Voice · powered by Agni"
        title="Calls"
        desc="Sia makes and takes calls in Hinglish or English. Every call gets a recording, transcript, summary and structured outcome."
        actions={
          <div className="flex items-center gap-2 rounded-xl border border-line bg-white p-1 pl-3 shadow-soft">
            <span className="text-xs text-ink-500">Sia, call</span>
            <select value={who} onChange={(e) => setWho(e.target.value)} className="h-8 bg-transparent text-sm font-medium text-ink-900 outline-none">
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                const id = start(who, "follow_up");
                if (id) setTimeout(() => {
                  const c = useSia.getState().jobs.find((j) => j.id === id)?.callId;
                  if (c) router.replace(`/calls?id=${c}`);
                }, 1500);
              }}
            >
              <Phone size={13} /> Call now
            </Button>
          </div>
        }
      />

      <div className="mb-5 grid grid-cols-3 gap-3">
        {[
          { l: "Calls handled", v: calls.length },
          { l: "Minutes on phone", v: totalMin },
          { l: "Needed you", v: calls.filter((c) => c.outcome.includes("decision")).length },
        ].map((x) => (
          <div key={x.l} className="rounded-2xl border border-line bg-white px-4 py-3 shadow-soft">
            <p className="text-xs text-ink-500">{x.l}</p>
            <p className="font-display text-2xl font-semibold text-ink-950">{x.v}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[340px_1fr] [&>*]:min-w-0">
        <Card className="h-fit overflow-hidden">
          <ul className="divide-y divide-line">
            {sorted.map((c) => {
              const ct = contacts.find((x) => x.id === c.contactId);
              const Icon = c.status === "no_answer" ? PhoneMissed : c.direction === "inbound" ? PhoneIncoming : PhoneOutgoing;
              return (
                <li key={c.id}>
                  <button
                    onClick={() => router.replace(`/calls?id=${c.id}`)}
                    className={cn("flex w-full items-start gap-3 p-4 text-left transition-colors cursor-pointer", c.id === selId ? "bg-brand-50" : "hover:bg-cream-100")}
                  >
                    <Avatar contact={ct} size={38} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-ink-900">{ct?.name}</p>
                        <span className="text-[11px] text-ink-400">{dayLabel(c.startedAt)}</span>
                      </div>
                      <p className="flex items-center gap-1 truncate text-xs text-ink-500">
                        <Icon size={11} className={c.status === "no_answer" ? "text-rose-500" : "text-brand-500"} /> {c.purpose}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        {statusBadge(c)}
                        {c.durationSec > 0 && <span className="text-[11px] text-ink-400">{duration(c.durationSec)}</span>}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>

        {sel ? <CallDetail key={sel.id} call={sel} /> : <Card><Empty icon={<Phone size={20} />} title="No calls yet" /></Card>}
      </div>
    </div>
  );
}

function CallDetail({ call }: { call: Call }) {
  const contact = useSia((s) => s.contacts.find((c) => c.id === call.contactId));
  const resync = useSia((s) => s.resyncCall);
  const live = call.status === "queued" || call.status === "ringing" || call.status === "in_progress";
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setPos((p) => (p >= call.durationSec ? (setPlaying(false), 0) : p + 4)), 250);
    return () => clearInterval(t);
  }, [playing, call.durationSec]);

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className={cn("relative p-5", live ? "bg-ink-950 text-white" : "bg-gradient-to-br from-brand-50 to-white")}>
          {live && <div className="absolute -top-20 right-0 h-56 w-56 rounded-full bg-brand-500/40 blur-3xl" />}
          <div className="relative flex flex-wrap items-center gap-4">
            <div className="relative">
              {live && <span className="absolute inset-0 rounded-full bg-brand-500 animate-pulse-ring" />}
              <Avatar contact={contact} size={56} />
            </div>
            <div className="min-w-0 flex-1">
              <p className={cn("font-display text-xl font-semibold", live ? "text-white" : "text-ink-950")}>{contact?.name}</p>
              <p className={cn("text-sm", live ? "text-ink-300" : "text-ink-600")}>
                {call.purpose} · {call.direction === "inbound" ? "Inbound" : "Outbound"} · {dayLabel(call.startedAt)} {time(call.startedAt)}
              </p>
              <p className={cn("mt-1 flex flex-wrap items-center gap-1.5 text-xs", live ? "text-ink-300" : "text-ink-500")}>
                {call.live ? (
                  <>
                    <Badge tone="green" dot>Real call · Agni</Badge>
                    {call.toNumber && <span className="font-mono">{call.toNumber}</span>}
                    {call.redirected && <span>(test number, standing in for {contact?.name.split(" ")[0]})</span>}
                  </>
                ) : (
                  <Badge>Simulated</Badge>
                )}
              </p>
            </div>
            {statusBadge(call)}
            {call.live && !live && (
              <Button size="sm" onClick={() => resync(call.id)} title="Fetch transcript, analysis and recording again from Agni">
                <RefreshCw size={12} /> Re-sync
              </Button>
            )}
          </div>

          {call.error && <p className="relative mt-4 rounded-xl bg-red-50 p-3 text-xs text-red-800 ring-1 ring-red-200">{call.error}</p>}

          {/* player */}
          {!live && call.recordingUrl && (
            <audio controls src={`/api/recording/${call.id}`} className="relative mt-5 w-full" preload="none">
              <track kind="captions" />
            </audio>
          )}
          {!live && !call.recordingUrl && !call.live && call.durationSec > 0 && (
            <div className="relative mt-5 flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-line">
              <button
                onClick={() => setPlaying((p) => !p)}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-500 text-white shadow-glow hover:bg-brand-600 cursor-pointer"
              >
                {playing ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
              </button>
              <div className="relative flex h-10 flex-1 items-center gap-[2px] overflow-hidden">
                {Array.from({ length: 80 }).map((_, i) => {
                  const h = 20 + Math.abs(Math.sin(i * 1.7) * 60) + ((i * 13) % 20);
                  const done = i / 80 < pos / call.durationSec;
                  return <span key={i} className={cn("w-full rounded-full", done ? "bg-brand-500" : "bg-cream-200")} style={{ height: `${h}%` }} />;
                })}
              </div>
              <span className="w-20 text-right font-mono text-xs text-ink-500">
                {duration(pos)} / {duration(call.durationSec)}
              </span>
            </div>
          )}
          {live && (
            <div className="relative mt-5 flex items-center gap-3 text-brand-300">
              <Waveform active={call.status === "in_progress"} bars={40} className="flex-1" />
              <span className="font-mono text-xs text-ink-300">{call.status === "queued" ? "dialling…" : call.status === "ringing" ? "ringing…" : duration(call.durationSec)}</span>
            </div>
          )}
        </div>
      </Card>

      {call.summary && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader title="Summary" icon={<Sparkles size={15} />} />
            <p className="px-5 pb-5 text-[13.5px] leading-relaxed text-ink-700">{call.summary}</p>
          </Card>
          <Card>
            <CardHeader title="Extracted outcome" icon={<Target size={15} />} sub="Post-call analysis" />
            <dl className="space-y-2 px-5 pb-5">
              {call.analysis.map((a) => (
                <div key={a.label} className="flex items-start justify-between gap-3 border-b border-dashed border-line pb-2 last:border-0">
                  <dt className="text-xs text-ink-500">{a.label}</dt>
                  <dd className="text-right text-[13px] font-medium text-ink-900">
                    {a.label === "Outcome" ? <Badge tone={a.value === "done" ? "green" : a.value === "needs_owner" ? "amber" : "red"}>{a.value}</Badge> : a.value}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader title={live ? "Live transcript" : "Transcript"} icon={<FileText size={15} />} />
        <div className="px-5 pb-5">
          {call.live && live && call.transcript.length === 0 ? (
            <p className="text-sm text-ink-500">
              {call.status === "in_progress" ? "Sia is talking to them now. " : ""}Agni shares the full transcript, recording and summary a few seconds after the call ends. They will appear here automatically.
            </p>
          ) : call.transcript.length === 0 && !live ? (
            <p className="text-sm text-ink-500">{call.status === "no_answer" ? "No transcript — the call wasn't answered." : "No transcript yet."}</p>
          ) : (
            <LiveTranscript call={call} full={!live} />
          )}
        </div>
      </Card>
    </div>
  );
}
