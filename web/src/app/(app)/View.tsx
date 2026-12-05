"use client";

import Link from "next/link";
import {
  Activity as ActivityIcon,
  ArrowRight,
  CalendarDays,
  CheckSquare,
  MessageCircle,
  MessagesSquare,
  Phone,
  ShieldCheck,
  Sparkles,
  Sun,
  Zap,
} from "lucide-react";
import { useSia } from "@/lib/store";
import type { ActivityKind } from "@/lib/types";
import { ago, cn, greeting, isToday, OWNER, time, TZ } from "@/lib/utils";
import { ApprovalCard, GiveJob, JobCard } from "@/components/Agent";
import { Avatar, Badge, Button, Card, CardHeader, Empty, SiaMark, Stat, TextLink } from "@/components/ui";

const ACT_ICON: Record<ActivityKind, typeof Phone> = {
  whatsapp: MessageCircle,
  call: Phone,
  approval: ShieldCheck,
  task: CheckSquare,
  meeting: CalendarDays,
  system: Zap,
};

export function Dashboard() {
  const s = useSia();
  const pending = s.approvals.filter((a) => a.status === "pending");
  const todayMsgs = s.messages.filter((m) => isToday(m.at));
  const callsToday = s.calls.filter((c) => isToday(c.startedAt));
  const handledBySia = todayMsgs.filter((m) => m.from === "sia").length;
  const todayMeetings = s.meetings
    .filter((m) => isToday(m.start) && m.status !== "cancelled")
    .sort((a, b) => +new Date(a.start) - +new Date(b.start));
  const weekMeetings = s.meetings.filter((m) => m.status !== "cancelled" && new Date(m.start) > new Date() && +new Date(m.start) - +new Date() < 7 * 86400000);
  const myTasks = s.tasks.filter((t) => t.status !== "done" && t.assignee === "me");
  const jobs = s.jobs.slice(0, 3);
  const nextMeeting = s.meetings
    .filter((m) => m.status !== "cancelled" && new Date(m.start) > new Date())
    .sort((a, b) => +new Date(a.start) - +new Date(b.start))[0];
  const contact = (id?: string) => s.contacts.find((c) => c.id === id);

  return (
    <div className="space-y-6">
      {/* HERO */}
      <section className="relative overflow-hidden rounded-3xl bg-ink-950 p-6 text-white shadow-lift md:p-8">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-28 right-10 h-80 w-80 rounded-full bg-brand-500/40 blur-3xl" />
          <div className="absolute -bottom-32 -left-10 h-72 w-72 rounded-full bg-brand-700/30 blur-3xl" />
          <div className="dot-grid absolute inset-0 opacity-20" />
        </div>
        <div className="relative grid gap-6 md:grid-cols-[1.4fr_1fr] md:items-center">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs text-brand-100 ring-1 ring-white/15">
              <Sun size={13} className="text-brand-300" />
              {new Date().toLocaleDateString("en-IN", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" })}
            </div>
            <h1 className="font-display text-3xl leading-tight font-semibold md:text-[40px]">
              {greeting()}, {OWNER.first}.
              <br />
              <span className="bg-gradient-to-r from-brand-300 to-brand-500 bg-clip-text text-transparent">
                {pending.length ? `${pending.length} things need you.` : "Nothing needs you."}
              </span>{" "}
              <span className="text-ink-300">Sia has the rest.</span>
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-300">
              Sia handled <b className="text-white">{handledBySia} replies</b> and <b className="text-white">{callsToday.length} calls</b> today.
              {nextMeeting && (
                <>
                  {" "}
                  Next up: <b className="text-white">{nextMeeting.title}</b> at {time(nextMeeting.start)}.
                </>
              )}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/approvals">
                <Button variant="primary">
                  <ShieldCheck size={15} /> Review decisions
                </Button>
              </Link>
              <Link href="/ask">
                <Button className="bg-white/10 text-white ring-white/15 hover:bg-white/15">
                  <MessagesSquare size={15} /> Ask Sia
                </Button>
              </Link>
              <Button className="bg-white/10 text-white ring-white/15 hover:bg-white/15" onClick={() => s.simulateIncoming()}>
                <MessageCircle size={15} /> Simulate a WhatsApp
              </Button>
            </div>
          </div>

          {/* morning briefing */}
          <div className="rounded-2xl bg-white/[0.06] p-5 ring-1 ring-white/10 backdrop-blur">
            <div className="mb-3 flex items-center gap-2.5">
              <SiaMark size={30} />
              <div>
                <p className="text-sm font-semibold">Morning briefing</p>
                <p className="text-[11px] text-ink-400">Sent to your WhatsApp at {s.settings.briefingTime}</p>
              </div>
            </div>
            <ul className="space-y-2 text-[13px] text-ink-200">
              <li className="flex gap-2">
                <span className="text-brand-400">●</span> {todayMeetings.length} meetings today
                {todayMeetings[0] && ` — first at ${time(todayMeetings[0].start)}`}
              </li>
              <li className="flex gap-2">
                <span className="text-brand-400">●</span> {pending.length} decisions waiting ({pending.map((a) => contact(a.contactId)?.name.split(" ")[0]).join(", ") || "none"})
              </li>
              <li className="flex gap-2">
                <span className="text-brand-400">●</span> {myTasks.filter((t) => t.priority === "high").length} high-priority tasks on you
              </li>
              <li className="flex gap-2">
                <span className="text-brand-400">●</span> VIP: Neha wants the November MIS
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* STATS */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat accent label="Waiting on you" value={pending.length} icon={<ShieldCheck size={16} />} hint="Approvals & decisions" />
        <Stat label="Conversations today" value={new Set(todayMsgs.map((m) => m.threadId)).size} icon={<MessageCircle size={16} />} hint={`${todayMsgs.length} messages`} />
        <Stat label="Calls by Sia" value={callsToday.length} icon={<Phone size={16} />} hint="Today" />
        <Stat label="Meetings this week" value={weekMeetings.length} icon={<CalendarDays size={16} />} hint={`${weekMeetings.filter((m) => m.arrangedBy === "sia").length} arranged by Sia`} />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.55fr_1fr] [&>*]:min-w-0">
        <div className="space-y-6">
          {/* NEEDS YOU */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-ink-900">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-500" />
                </span>
                Needs your decision
              </h2>
              <TextLink href="/approvals">View all →</TextLink>
            </div>
            <div className="space-y-3">
              {pending.length === 0 ? (
                <Card>
                  <Empty icon={<ShieldCheck size={20} />} title="All clear" desc="Sia will ping you here and on WhatsApp when she needs a call from you." />
                </Card>
              ) : (
                pending.slice(0, 2).map((a) => <ApprovalCard key={a.id} a={a} compact />)
              )}
              {pending.length > 2 && (
                <Link href="/approvals" className="block rounded-xl border border-dashed border-brand-300 py-2.5 text-center text-sm font-medium text-brand-700 hover:bg-brand-50">
                  +{pending.length - 2} more waiting
                </Link>
              )}
            </div>
          </div>

          {/* GIVE A JOB */}
          <div>
            <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold text-ink-900">
              <Sparkles size={17} className="text-brand-500" /> Give Sia a job
            </h2>
            <GiveJob />
            {jobs.length > 0 && (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {jobs.map((j) => (
                  <JobCard key={j.id} job={j} />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          {/* SCHEDULE */}
          <Card>
            <CardHeader title="Today's schedule" icon={<CalendarDays size={15} />} action={<TextLink href="/meetings">Calendar →</TextLink>} />
            <div className="px-5 pb-5">
              {todayMeetings.length === 0 && <p className="text-sm text-ink-500">No meetings today.</p>}
              <ol className="relative space-y-4 border-l-2 border-dashed border-line pl-5">
                {todayMeetings.map((m) => {
                  const past = new Date(m.end) < new Date();
                  const now = new Date(m.start) <= new Date() && !past;
                  return (
                    <li key={m.id} className="relative">
                      <span
                        className={cn(
                          "absolute top-1 -left-[27px] h-3 w-3 rounded-full ring-4 ring-white",
                          now ? "bg-brand-500" : past ? "bg-ink-300" : "bg-brand-200",
                        )}
                      />
                      <div className={cn(past && "opacity-50")}>
                        <p className="text-xs font-semibold text-brand-700">
                          {time(m.start)} – {time(m.end)} {now && <Badge tone="brand">Now</Badge>}
                        </p>
                        <p className="text-sm font-semibold text-ink-900">{m.title}</p>
                        <p className="text-xs text-ink-500">
                          {m.location}
                          {m.arrangedBy === "sia" && " · arranged by Sia"}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </Card>

          {/* ACTIVITY */}
          <Card>
            <CardHeader title="What Sia did" icon={<ActivityIcon size={15} />} sub="Live activity log" />
            <ul className="scroll-thin max-h-[420px] space-y-1 overflow-y-auto px-3 pb-4">
              {s.activity.slice(0, 14).map((a) => {
                const Icon = ACT_ICON[a.kind];
                const c = contact(a.contactId);
                const body = (
                  <div className="flex items-start gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-cream-100">
                    {c ? <Avatar contact={c} size={28} /> : <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-50 text-brand-600"><Icon size={13} /></span>}
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] leading-snug text-ink-800">{a.text}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-ink-400">
                        <Icon size={10} /> {ago(a.at)}
                      </p>
                    </div>
                    {a.href && <ArrowRight size={13} className="mt-1 text-ink-300" />}
                  </div>
                );
                return <li key={a.id}>{a.href ? <Link href={a.href}>{body}</Link> : body}</li>;
              })}
            </ul>
          </Card>
        </div>
      </section>
    </div>
  );
}
