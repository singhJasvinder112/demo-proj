import {
  ArrowRight,
  Brain,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckSquare,
  Database,
  Filter,
  HelpCircle,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  Zap,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

function Spark({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none">
      <path d="M12 2.5c.6 3.9 2.4 5.9 6.5 6.5-4.1.6-5.9 2.6-6.5 6.5-.6-3.9-2.4-5.9-6.5-6.5 4.1-.6 5.9-2.6 6.5-6.5Z" fill="currentColor" />
      <path d="M18.5 14.5c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3Z" fill="currentColor" opacity=".75" />
    </svg>
  );
}

/* ---------------------------------------------------------------- HERO ORBIT */
export function OrbitDiagram() {
  const nodes = [
    { label: "WhatsApp", icon: MessageCircle, x: 50, y: 6 },
    { label: "Calls", icon: Phone, x: 91, y: 30 },
    { label: "Calendar", icon: CalendarDays, x: 91, y: 72 },
    { label: "Tasks", icon: CheckSquare, x: 50, y: 95 },
    { label: "Memory", icon: Database, x: 9, y: 72 },
    { label: "You", icon: User, x: 9, y: 30 },
  ];
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[460px]">
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
        <defs>
          <radialGradient id="glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ff8a3d" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#ff8a3d" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="46" fill="url(#glow)" />
        <circle cx="50" cy="50" r="42" fill="none" stroke="#ffc79f" strokeWidth="0.3" strokeDasharray="1 1.5" />
        <circle cx="50" cy="50" r="28" fill="none" stroke="#ffc79f" strokeWidth="0.3" />
        {nodes.map((n) => (
          <line key={n.label} x1="50" y1="50" x2={n.x} y2={n.y} stroke="#f26b1d" strokeWidth="0.35" strokeDasharray="1.2 1.2" className="animate-dash" opacity="0.7" />
        ))}
      </svg>
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="relative">
          <span className="absolute inset-0 rounded-full bg-brand-400 animate-pulse-ring" />
          <div className="relative grid h-28 w-28 place-items-center rounded-full bg-gradient-to-br from-brand-400 via-brand-500 to-brand-700 text-white shadow-glow">
            <div className="flex flex-col items-center">
              <Spark size={34} />
              <span className="mt-1 font-display text-lg font-semibold">Sia</span>
            </div>
          </div>
        </div>
      </div>
      {nodes.map((n, i) => (
        <div
          key={n.label}
          className="absolute -translate-x-1/2 -translate-y-1/2 animate-float"
          style={{ left: `${n.x}%`, top: `${n.y}%`, animationDelay: `${i * 0.7}s` }}
        >
          <div className="flex items-center gap-2 rounded-2xl border border-line bg-white px-3 py-2 shadow-lift">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand-600">
              <n.icon size={14} />
            </span>
            <span className="text-[13px] font-semibold text-ink-900">{n.label}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------- ARCHITECTURE FLOW */
function FlowNode({ icon, title, sub, tone = "white" }: { icon: ReactNode; title: string; sub: string; tone?: "white" | "dark" }) {
  return (
    <div className={cn("flex items-center gap-3 rounded-2xl p-3 shadow-soft", tone === "dark" ? "bg-white/10 ring-1 ring-white/15" : "border border-line bg-white")}>
      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", tone === "dark" ? "bg-brand-500 text-white" : "bg-brand-50 text-brand-600")}>{icon}</span>
      <div className="min-w-0">
        <p className={cn("text-[13.5px] font-semibold", tone === "dark" ? "text-white" : "text-ink-900")}>{title}</p>
        <p className={cn("text-[11.5px] leading-snug", tone === "dark" ? "text-ink-300" : "text-ink-500")}>{sub}</p>
      </div>
    </div>
  );
}

function FlowArrow() {
  return (
    <div className="flex items-center justify-center py-2 lg:py-0">
      <svg viewBox="0 0 60 20" className="h-5 w-14 rotate-90 text-brand-400 lg:rotate-0">
        <line x1="0" y1="10" x2="50" y2="10" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" className="animate-dash" />
        <path d="M48 4 L58 10 L48 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function ArchitectureDiagram() {
  return (
    <div className="grid items-center gap-2 lg:grid-cols-[1fr_auto_1.15fr_auto_1fr]">
      <div className="space-y-2.5">
        <p className="mb-1 text-center text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-500">Comes in</p>
        <FlowNode icon={<MessageCircle size={16} />} title="WhatsApp messages" sub="Every chat on your number" />
        <FlowNode icon={<Phone size={16} />} title="Phone calls" sub="Inbound calls & call results" />
        <FlowNode icon={<User size={16} />} title="Your instructions" sub="App chat or “Message yourself”" />
        <FlowNode icon={<CalendarDays size={16} />} title="Calendar & clock" sub="Free/busy, reminders, briefings" />
      </div>
      <FlowArrow />
      <div className="relative overflow-hidden rounded-3xl bg-ink-950 p-5 text-white shadow-lift">
        <div className="absolute -top-16 -right-10 h-48 w-48 rounded-full bg-brand-500/40 blur-3xl" />
        <div className="relative">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 shadow-glow">
              <Spark />
            </span>
            <div>
              <p className="font-display text-lg font-semibold">Sia&apos;s brain</p>
              <p className="text-[11px] text-ink-400">OpenAI + memory + rules</p>
            </div>
          </div>
          <div className="space-y-2">
            <FlowNode tone="dark" icon={<Brain size={16} />} title="1 · Understand" sub="Who is this, what do they want, how urgent?" />
            <FlowNode tone="dark" icon={<Database size={16} />} title="2 · Remember" sub="Past chats, calls, promises, preferences" />
            <FlowNode tone="dark" icon={<Sparkles size={16} />} title="3 · Decide" sub="Reply, call, schedule, or ask you" />
            <FlowNode tone="dark" icon={<ShieldCheck size={16} />} title="4 · Policy guard" sub="Autonomy, money, VIPs, quiet hours" />
          </div>
        </div>
      </div>
      <FlowArrow />
      <div className="space-y-2.5">
        <p className="mb-1 text-center text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-500">Goes out</p>
        <FlowNode icon={<MessageCircle size={16} />} title="Replies on WhatsApp" sub="In your tone, signed by Sia" />
        <FlowNode icon={<Phone size={16} />} title="Makes calls" sub="Schedules, follows up, reminds" />
        <FlowNode icon={<CalendarCheck size={16} />} title="Books meetings" sub="Invite + location + reminder" />
        <FlowNode icon={<HelpCircle size={16} />} title="Asks you" sub="Only when it really matters" />
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- SEQUENCE DIAGRAM */
type Lane = 0 | 1 | 2;
const LANES = [
  { label: "Rahul (client)", icon: Users },
  { label: "Sia", icon: Sparkles },
  { label: "You", icon: User },
];

const STEPS: { from: Lane; to: Lane; text: string; note?: string; self?: boolean }[] = [
  { from: 0, to: 1, text: "“Kal 3 baje wali meeting parso 4 baje kar sakte hain?”" },
  { from: 1, to: 1, self: true, text: "Checks calendar → parso 4pm is free. Rescheduling needs approval." },
  { from: 1, to: 0, text: "“Main Jasvinder se confirm karke batati hoon 🙏”" },
  { from: 1, to: 2, text: "“Rahul wants tomorrow 3pm → day-after 4pm. 1=OK 2=Keep 3=Other”", note: "WhatsApp + app" },
  { from: 2, to: 1, text: "Taps “1”" },
  { from: 1, to: 1, self: true, text: "Moves the calendar event, updates the invite" },
  { from: 1, to: 0, text: "“Confirmed ✅ Parso 4 baje. Pricing deck saath hoga.”" },
];

export function SequenceDiagram() {
  const center = (l: Lane) => (l * 2 + 1) * (100 / 6);
  return (
    <div className="rounded-3xl border border-line bg-white p-5 shadow-soft md:p-8">
      <div className="grid grid-cols-3 gap-2">
        {LANES.map((l, i) => (
          <div key={l.label} className="flex flex-col items-center gap-2">
            <span
              className={cn(
                "grid h-12 w-12 place-items-center rounded-2xl",
                i === 1 ? "bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-glow" : i === 2 ? "bg-ink-900 text-white" : "bg-sky-100 text-sky-700",
              )}
            >
              <l.icon size={20} />
            </span>
            <p className="text-center text-xs font-semibold text-ink-800 md:text-sm">{l.label}</p>
          </div>
        ))}
      </div>
      <div className="relative mt-4">
        {[0, 1, 2].map((l) => (
          <div key={l} className="absolute top-0 bottom-0 w-px border-l-2 border-dashed border-line" style={{ left: `${center(l as Lane)}%` }} />
        ))}
        <div className="relative space-y-5 py-3">
          {STEPS.map((st, i) => {
            if (st.self) {
              return (
                <div key={i} className="relative flex" style={{ paddingLeft: `calc(${center(st.from)}% - 4px)` }}>
                  <div className="ml-3 flex max-w-[60%] items-start gap-2 rounded-xl bg-brand-50 px-3 py-2 text-[11.5px] leading-snug text-brand-800 ring-1 ring-brand-200 md:text-xs">
                    <Zap size={12} className="mt-0.5 shrink-0" /> {st.text}
                  </div>
                  <span className="absolute top-3 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-brand-500 ring-4 ring-white" style={{ left: `${center(st.from)}%` }} />
                </div>
              );
            }
            const left = Math.min(center(st.from), center(st.to));
            const width = Math.abs(center(st.from) - center(st.to));
            const rightward = st.to > st.from;
            return (
              <div key={i} className="relative pb-1">
                <p
                  className="px-2 text-center text-[11px] leading-snug text-ink-700 md:text-[12.5px]"
                  style={{ marginLeft: `${left}%`, width: `${width}%` }}
                >
                  {st.text}
                  {st.note && <span className="ml-1 rounded-full bg-cream-100 px-1.5 text-[10px] text-ink-500">{st.note}</span>}
                </p>
                <div className="mt-2" style={{ marginLeft: `${left}%`, width: `${width}%` }}>
                  <div className={cn("relative h-0.5", st.from === 1 ? "bg-brand-500" : st.from === 2 ? "bg-ink-900" : "bg-sky-500")}>
                    <span
                      className={cn(
                        "absolute -top-[5px] h-0 w-0 border-y-[6px] border-y-transparent",
                        rightward ? "right-0 border-l-[9px]" : "left-0 border-r-[9px]",
                        st.from === 1 ? (rightward ? "border-l-brand-500" : "border-r-brand-500") : st.from === 2 ? "border-r-ink-900" : "border-l-sky-500",
                      )}
                    />
                  </div>
                </div>
                <span className="absolute bottom-0 flex h-6 w-6 -translate-x-1/2 translate-y-[9px] items-center justify-center rounded-full bg-white text-[10px] font-bold text-ink-500 ring-1 ring-line" style={{ left: `${center(st.from)}%` }}>
                  {i + 1}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- MEETING STATE MACHINE */
function StateBox({ n, title, sub, tone = "default" }: { n?: string; title: string; sub: string; tone?: "default" | "brand" | "dark" | "green" }) {
  return (
    <div
      className={cn(
        "relative rounded-2xl p-3.5 shadow-soft",
        tone === "brand" && "bg-gradient-to-br from-brand-500 to-brand-600 text-white",
        tone === "dark" && "bg-ink-900 text-white",
        tone === "green" && "border border-emerald-200 bg-emerald-50",
        tone === "default" && "border border-line bg-white",
      )}
    >
      {n && (
        <span className={cn("mb-1.5 inline-block font-mono text-[10px] font-semibold", tone === "default" || tone === "green" ? "text-brand-600" : "text-brand-200")}>
          STEP {n}
        </span>
      )}
      <p className={cn("text-[13.5px] font-semibold", tone === "default" ? "text-ink-900" : tone === "green" ? "text-emerald-800" : "text-white")}>{title}</p>
      <p className={cn("mt-0.5 text-[11.5px] leading-snug", tone === "default" ? "text-ink-500" : tone === "green" ? "text-emerald-700" : "text-white/75")}>{sub}</p>
    </div>
  );
}

const Down = () => (
  <div className="flex justify-center py-1.5 text-brand-400">
    <svg width="14" height="24" viewBox="0 0 14 24">
      <line x1="7" y1="0" x2="7" y2="18" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" className="animate-dash" />
      <path d="M2 16 L7 22 L12 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  </div>
);

export function MeetingFlow() {
  return (
    <div className="rounded-3xl border border-line bg-white/70 p-5 shadow-soft md:p-8">
      <div className="grid gap-3 md:grid-cols-4">
        <StateBox n="1" title="You ask" sub="“Amit se next week milna hai”" tone="dark" />
        <StateBox n="2" title="Check calendar" sub="Finds 2–3 free slots, respects quiet hours" />
        <StateBox n="3" title="Propose" sub="Calls (Agni) or WhatsApps the contact" tone="brand" />
        <StateBox n="4" title="Listen" sub="Contact accepts, counters, or asks a question" />
      </div>
      <Down />
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-2xl border-2 border-dashed border-emerald-200 p-3">
          <p className="mb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Accepted</p>
          <StateBox title="Book it" sub="Sia confirms straight away" tone="green" />
        </div>
        <div className="rounded-2xl border-2 border-dashed border-brand-200 p-3">
          <p className="mb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-brand-700">Counter-offer · contact on Auto</p>
          <StateBox title="Free? Accept it" sub="New slot is free → Sia accepts and books" />
        </div>
        <div className="rounded-2xl border-2 border-dashed border-amber-300 p-3">
          <p className="mb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-amber-700">Counter-offer · Draft / VIP</p>
          <StateBox title="Ask you" sub="“Let me confirm” → approval → resume" tone="dark" />
        </div>
      </div>
      <Down />
      <div className="grid gap-3 md:grid-cols-3">
        <StateBox n="5" title="Confirm & invite" sub="WhatsApp confirmation + calendar invite + location pin" tone="brand" />
        <StateBox n="6" title="Remind" sub="Day-of reminder to both sides, 2h before" />
        <StateBox n="7" title="Follow up" sub="After the meeting: notes, tasks, thank-you" />
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- AUTONOMY */
export function AutonomyDiagram() {
  const levels = [
    {
      name: "Auto-reply",
      who: "Team, vendors, network",
      color: "emerald",
      flow: ["Message arrives", "Sia replies & acts", "You see it in the digest"],
      chat: { in: "Sir kal 5 baje free hain?", out: "Haan Priya, 5–5:30 free hai. Block kar diya ✅" },
    },
    {
      name: "Draft first",
      who: "Clients, prospects, CA",
      color: "amber",
      flow: ["Message arrives", "Sia drafts a reply", "You tap Approve → sent"],
      chat: { in: "Rough pricing bhej sakte ho?", out: "📝 Draft waiting for your approval" },
    },
    {
      name: "Notify only",
      who: "VIPs, investors, family",
      color: "violet",
      flow: ["Message arrives", "Sia stays quiet", "You get an alert + task"],
      chat: { in: "Can we move the board call?", out: "🔔 VIP message — over to you" },
    },
  ] as const;
  const tone = {
    emerald: { ring: "ring-emerald-200", bg: "bg-emerald-50", text: "text-emerald-700", dot: "bg-emerald-500" },
    amber: { ring: "ring-amber-200", bg: "bg-amber-50", text: "text-amber-700", dot: "bg-amber-500" },
    violet: { ring: "ring-violet-200", bg: "bg-violet-50", text: "text-violet-700", dot: "bg-violet-500" },
  };
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {levels.map((l) => {
        const t = tone[l.color];
        return (
          <div key={l.name} className={cn("rounded-3xl bg-white p-5 shadow-soft ring-1", t.ring)}>
            <div className="flex items-center gap-2">
              <span className={cn("h-2.5 w-2.5 rounded-full", t.dot)} />
              <p className="font-display text-lg font-semibold text-ink-900">{l.name}</p>
            </div>
            <p className="text-xs text-ink-500">{l.who}</p>
            <ol className="mt-4 space-y-0">
              {l.flow.map((f, i) => (
                <li key={f} className="flex items-stretch gap-3">
                  <div className="flex flex-col items-center">
                    <span className={cn("grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold", t.bg, t.text)}>{i + 1}</span>
                    {i < l.flow.length - 1 && <span className="w-px flex-1 bg-line" />}
                  </div>
                  <p className="pb-3 pt-0.5 text-[13px] text-ink-700">{f}</p>
                </li>
              ))}
            </ol>
            <div className="mt-2 space-y-1.5 rounded-2xl bg-[#faf5ee] p-3">
              <p className="max-w-[85%] rounded-xl rounded-bl-sm bg-white px-2.5 py-1.5 text-[12px] text-ink-800 shadow-sm">{l.chat.in}</p>
              <p className={cn("ml-auto max-w-[85%] rounded-xl rounded-br-sm px-2.5 py-1.5 text-[12px] shadow-sm", l.color === "emerald" ? "bg-brand-500 text-white" : cn(t.bg, t.text))}>
                {l.chat.out}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------- MEMORY PIPELINE */
export function MemoryPipeline() {
  const steps = [
    { icon: HelpCircle, title: "Your question", sub: "“Rahul ne pricing ke baare mein kya kaha?”" },
    { icon: Brain, title: "Understand", sub: "Person: Rahul · Topic: pricing · Time: any" },
    { icon: Filter, title: "Filter", sub: "Exact lookups — date, person, channel" },
    { icon: Search, title: "Semantic search", sub: "Meaning-based match across chats & transcripts" },
    { icon: Sparkles, title: "Grounded answer", sub: "Short answer + links to the exact message or call" },
  ];
  return (
    <div className="grid gap-3 md:grid-cols-5">
      {steps.map((s, i) => (
        <div key={s.title} className="relative">
          <div className={cn("h-full rounded-2xl p-4 shadow-soft", i === 4 ? "bg-gradient-to-br from-brand-500 to-brand-700 text-white" : "border border-line bg-white")}>
            <span className={cn("grid h-9 w-9 place-items-center rounded-xl", i === 4 ? "bg-white/15" : "bg-brand-50 text-brand-600")}>
              <s.icon size={17} />
            </span>
            <p className={cn("mt-3 text-sm font-semibold", i === 4 ? "text-white" : "text-ink-900")}>{s.title}</p>
            <p className={cn("mt-1 text-[12px] leading-snug", i === 4 ? "text-brand-100" : "text-ink-500")}>{s.sub}</p>
          </div>
          {i < steps.length - 1 && (
            <ArrowRight size={16} className="absolute top-1/2 -right-3 z-10 hidden -translate-y-1/2 rounded-full bg-cream-50 text-brand-500 md:block" />
          )}
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------- DAILY RHYTHM */
export function DailyRhythm() {
  const items = [
    { t: "08:00", title: "Morning briefing", sub: "Meetings, decisions, VIP messages, what's due", hot: true },
    { t: "09:00–19:00", title: "Handles the day", sub: "Replies, calls, schedules, chases follow-ups" },
    { t: "−2h", title: "Meeting reminders", sub: "To you and the other side, with location" },
    { t: "Any time", title: "Asks when needed", sub: "WhatsApp ping → you tap a number", hot: true },
    { t: "19:30", title: "Evening digest", sub: "Everything Sia did today, one line each" },
    { t: "21:00", title: "Quiet hours", sub: "No calls or messages till morning" },
  ];
  return (
    <div className="relative">
      <div className="absolute top-[30px] right-6 left-6 hidden h-1 rounded-full bg-gradient-to-r from-brand-200 via-brand-500 to-ink-800 md:block" />
      <div className="grid gap-4 md:grid-cols-6">
        {items.map((it) => (
          <div key={it.title} className="relative flex flex-col items-center text-center">
            <span className={cn("relative z-10 rounded-full px-3 py-1 font-mono text-[11px] font-semibold ring-4 ring-cream-50", it.hot ? "bg-brand-500 text-white" : "bg-white text-ink-800 ring-1")}>
              {it.t}
            </span>
            <div className="mt-6 h-full rounded-2xl border border-line bg-white p-3.5 shadow-soft">
              <p className="text-sm font-semibold text-ink-900">{it.title}</p>
              <p className="mt-1 text-[12px] leading-snug text-ink-500">{it.sub}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------- INTEGRATIONS HUB */
export function IntegrationHub() {
  const items = [
    { name: "WhatsAppX", sub: "WhatsApp on your number", icon: MessageCircle },
    { name: "Agni", sub: "AI voice calls", icon: Phone },
    { name: "Google Calendar", sub: "Slots & invites", icon: CalendarDays },
    { name: "OpenAI", sub: "Reasoning & language", icon: Brain },
  ];
  return (
    <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1">
        {items.slice(0, 2).map((i) => (
          <HubItem key={i.name} {...i} />
        ))}
      </div>
      <div className="mx-auto grid h-36 w-36 place-items-center rounded-full bg-ink-950 text-white shadow-lift ring-8 ring-brand-100">
        <div className="flex flex-col items-center gap-1">
          <span className="text-brand-400">
            <Spark size={30} />
          </span>
          <span className="font-display font-semibold">Sia</span>
          <span className="text-[10px] text-ink-400">Go API + Postgres</span>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1">
        {items.slice(2).map((i) => (
          <HubItem key={i.name} {...i} />
        ))}
      </div>
    </div>
  );
}

function HubItem({ name, sub, icon: Icon }: { name: string; sub: string; icon: typeof Phone }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-soft">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600">
        <Icon size={20} />
      </span>
      <div className="flex-1">
        <p className="font-semibold text-ink-900">{name}</p>
        <p className="text-xs text-ink-500">{sub}</p>
      </div>
      <Check size={16} className="text-emerald-500" />
    </div>
  );
}
