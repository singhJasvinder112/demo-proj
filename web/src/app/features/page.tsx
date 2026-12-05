import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  Bell,
  BookUser,
  Brain,
  CalendarCheck,
  Hand,
  Languages,
  ListChecks,
  Lock,
  MessageCircle,
  MessagesSquare,
  Mic,
  Moon,
  Phone,
  PhoneIncoming,
  Power,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
} from "lucide-react";
import {
  ArchitectureDiagram,
  AutonomyDiagram,
  DailyRhythm,
  IntegrationHub,
  MeetingFlow,
  MemoryPipeline,
  OrbitDiagram,
  SequenceDiagram,
} from "@/components/features/Diagrams";

export const metadata: Metadata = {
  title: "Sia · Features",
  description: "Everything Sia, your AI secretary, can do — with diagrams.",
};

const FEATURES = [
  { icon: MessageCircle, title: "WhatsApp on autopilot", desc: "Reads every chat on your number, replies in your tone (Hinglish too), and knows when to stay quiet.", tag: "Inbox" , href: "/inbox"},
  { icon: Phone, title: "Calls on your behalf", desc: "Sia phones people to fix meetings, follow up or remind — with a natural voice, and a full transcript after.", tag: "Calls", href: "/calls" },
  { icon: CalendarCheck, title: "Meeting arranging", desc: "Finds free slots, negotiates counter-offers, books the invite, shares the location and reminds both sides.", tag: "Meetings", href: "/meetings" },
  { icon: ShieldCheck, title: "Asks you only when needed", desc: "Money, commitments, VIPs or a change of plan? Sia says “let me confirm”, pings you, then confirms back.", tag: "Approvals", href: "/approvals" },
  { icon: MessagesSquare, title: "Ask Sia anything", desc: "“Aaj kisse baat hui?” “Rahul ne kya kaha?” — answers with links to the exact message or call.", tag: "Ask Sia", href: "/ask" },
  { icon: ListChecks, title: "Promise tracking", desc: "Spots commitments in chats and calls — yours and theirs — turns them into tasks and chases them.", tag: "Tasks", href: "/tasks" },
  { icon: BookUser, title: "Memory for every person", desc: "Builds a living profile: company, preferences, what you last discussed, what's pending between you.", tag: "Contacts", href: "/contacts" },
  { icon: UserCheck, title: "Per-person autonomy", desc: "Auto-reply for your team, draft-first for clients, notify-only for investors and family.", tag: "Contacts", href: "/contacts" },
  { icon: Sun, title: "Briefing & digest", desc: "8am WhatsApp briefing of your day; 7:30pm digest of everything Sia did. Read in 30 seconds.", tag: "Today", href: "/" },
  { icon: Hand, title: "Take over any time", desc: "Jump into a chat with “I'll take over” — Sia steps back instantly until you hand it back.", tag: "Inbox", href: "/inbox" },
  { icon: Power, title: "One-tap kill switch", desc: "Pause every outgoing call and message from the app, or by sending “STOP” to Sia on WhatsApp.", tag: "Settings", href: "/settings" },
  { icon: ScrollText, title: "Full audit trail", desc: "Every message and call links back to why Sia did it — so you can always check her reasoning.", tag: "Today", href: "/" },
];

const SOON = [
  { icon: PhoneIncoming, title: "Inbound receptionist", desc: "Sia answers your number when you're busy and books callbacks." },
  { icon: Mic, title: "Voice-note understanding", desc: "Transcribes WhatsApp voice notes and acts on them." },
  { icon: Bell, title: "Gmail triage", desc: "Summarises important email and drafts replies." },
  { icon: Languages, title: "Meeting notes", desc: "Ingests Meet/Zoom transcripts into action items." },
];

const SAFETY = [
  { icon: UserCheck, title: "Always transparent", desc: "Sia introduces herself as your assistant — she never pretends to be you." },
  { icon: Lock, title: "Never shares private info", desc: "Calendar details, contacts and money stay private unless you approve." },
  { icon: ShieldCheck, title: "Rules outside the AI", desc: "A deterministic policy layer checks every action before it goes out." },
  { icon: Moon, title: "Quiet hours", desc: "No calls or messages at night, no Sunday calls unless it's urgent." },
  { icon: Power, title: "Kill switch", desc: "One tap (or “STOP”) pauses everything outgoing, instantly." },
  { icon: ScrollText, title: "Audit everything", desc: "Each action is logged with its trigger, reasoning and result." },
];

const PHASES = [
  { n: "01", title: "Memory + Ask Sia", sub: "Read-only: timeline, summaries, Q&A" },
  { n: "02", title: "WhatsApp + approvals", sub: "Replies, drafts, human-in-the-loop" },
  { n: "03", title: "Tasks & briefings", sub: "Promises, reminders, digest" },
  { n: "04", title: "Calls + meetings", sub: "Agni voice, Google Calendar" },
  { n: "05", title: "Receptionist & more", sub: "Inbound, Gmail, meeting notes" },
];

function Section({ id, eyebrow, title, desc, children, dark }: { id?: string; eyebrow: string; title: React.ReactNode; desc?: string; children: React.ReactNode; dark?: boolean }) {
  return (
    <section id={id} className={dark ? "relative overflow-hidden bg-ink-950 py-20 text-white" : "py-20"}>
      {dark && (
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-40 left-1/3 h-96 w-96 rounded-full bg-brand-500/25 blur-3xl" />
          <div className="dot-grid absolute inset-0 opacity-10" />
        </div>
      )}
      <div className="relative mx-auto max-w-6xl px-5">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <p className={`mb-2 text-xs font-semibold uppercase tracking-[0.18em] ${dark ? "text-brand-400" : "text-brand-600"}`}>{eyebrow}</p>
          <h2 className={`font-display text-3xl font-semibold md:text-[42px] md:leading-[1.1] ${dark ? "text-white" : "text-ink-950"}`}>{title}</h2>
          {desc && <p className={`mt-4 text-[15px] leading-relaxed ${dark ? "text-ink-300" : "text-ink-600"}`}>{desc}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

export default function FeaturesPage() {
  return (
    <div className="bg-cream-50">
      {/* NAV */}
      <header className="sticky top-0 z-30 border-b border-line/70 bg-cream-50/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-glow">
              <Sparkles size={15} />
            </span>
            <span className="font-display text-lg font-semibold">Sia</span>
          </Link>
          <nav className="hidden items-center gap-5 text-sm text-ink-600 md:flex">
            <a href="#how" className="hover:text-ink-950">How it works</a>
            <a href="#features" className="hover:text-ink-950">Features</a>
            <a href="#loop" className="hover:text-ink-950">Human in the loop</a>
            <a href="#memory" className="hover:text-ink-950">Memory</a>
            <a href="#safety" className="hover:text-ink-950">Safety</a>
          </nav>
          <Link href="/" className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-xl bg-ink-950 px-4 text-sm font-medium text-white hover:bg-ink-800">
            Open the app <ArrowRight size={14} />
          </Link>
        </div>
      </header>

      {/* HERO */}
      <section className="grain relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-16 pb-20 md:grid-cols-[1.1fr_1fr] md:pt-24">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-medium text-brand-700 shadow-soft">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" /> Your AI secretary · WhatsApp · Calls · Calendar
            </span>
            <h1 className="mt-6 font-display text-5xl leading-[1.02] font-semibold text-ink-950 md:text-[68px]">
              She handles it.
              <br />
              <span className="bg-gradient-to-r from-brand-500 via-brand-600 to-brand-800 bg-clip-text text-transparent">You decide what matters.</span>
            </h1>
            <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-ink-600">
              Sia replies to your WhatsApp, calls people to fix meetings, tracks every promise — and only interrupts you when a decision is truly yours.
              Then she confirms back. Ask her anything about any conversation, any time.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/" className="inline-flex h-12 items-center gap-2 rounded-2xl bg-brand-500 px-6 font-medium text-white shadow-glow transition-colors hover:bg-brand-600">
                Try the live demo <ArrowRight size={16} />
              </Link>
              <Link href="/ask" className="inline-flex h-12 items-center gap-2 rounded-2xl bg-white px-6 font-medium text-ink-900 ring-1 ring-line hover:bg-cream-100">
                <MessagesSquare size={16} /> Ask Sia a question
              </Link>
            </div>
            <div className="mt-10 grid max-w-md grid-cols-3 gap-6">
              {[
                ["24/7", "on WhatsApp"],
                ["2 langs", "Hinglish & English"],
                ["1 tap", "to approve or stop"],
              ].map(([a, b]) => (
                <div key={a}>
                  <p className="font-display text-2xl font-semibold text-ink-950">{a}</p>
                  <p className="text-xs text-ink-500">{b}</p>
                </div>
              ))}
            </div>
          </div>
          <OrbitDiagram />
        </div>
      </section>

      {/* HOW */}
      <Section id="how" eyebrow="How it works" title={<>Everything flows through <span className="text-brand-600">one brain</span></>} desc="Messages, calls, your instructions and your calendar come in. Sia understands, remembers, decides — and a rule layer checks every action before anything goes out.">
        <ArchitectureDiagram />
      </Section>

      {/* FEATURES GRID */}
      <Section id="features" eyebrow="Features" title="A secretary that never drops the ball" desc="Every card below is live in the demo — click through and try it.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Link
              key={f.title}
              href={f.href}
              className="group relative overflow-hidden rounded-3xl border border-line bg-white p-6 shadow-soft transition-all hover:-translate-y-1 hover:border-brand-300 hover:shadow-lift"
            >
              <div className="absolute -top-12 -right-12 h-32 w-32 rounded-full bg-brand-100/0 transition-colors group-hover:bg-brand-100/70" />
              <div className="relative">
                <div className="flex items-center justify-between">
                  <span className={`grid h-12 w-12 place-items-center rounded-2xl ${i % 4 === 0 ? "bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-glow" : "bg-brand-50 text-brand-600"}`}>
                    <f.icon size={22} />
                  </span>
                  <span className="rounded-full bg-cream-100 px-2.5 py-0.5 text-[11px] font-medium text-ink-500 transition-colors group-hover:bg-brand-500 group-hover:text-white">
                    {f.tag} →
                  </span>
                </div>
                <h3 className="mt-5 font-display text-xl font-semibold text-ink-950">{f.title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-ink-600">{f.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </Section>

      {/* HUMAN IN THE LOOP */}
      <Section id="loop" dark eyebrow="Human in the loop" title={<>“Let me confirm and get back to you.”</>} desc="The heart of Sia. When a decision is yours, she buys time politely, asks you in one tap, and closes the loop — so the other person never waits on you, and you never lose control.">
        <SequenceDiagram />
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["On WhatsApp or the app", "Reply 1/2/3, quote the message, or type your own words — Sia relays them politely."],
            ["Works mid-call too", "Callers hear “I'll confirm and message you” — the call's outcome becomes an approval."],
            ["Never forgets", "No answer in a few hours? Sia nudges you once, then updates the other person."],
          ].map(([t, d]) => (
            <div key={t} className="rounded-2xl bg-white/[0.06] p-5 ring-1 ring-white/10">
              <p className="font-semibold text-white">{t}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-300">{d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* MEETINGS */}
      <Section eyebrow="Meeting arranging" title={<>From “milna hai” to <span className="text-brand-600">calendar invite</span></>} desc="One sentence from you starts a full workflow. Sia proposes, negotiates and books — pausing for you only when the rules say so.">
        <MeetingFlow />
      </Section>

      {/* AUTONOMY */}
      <Section eyebrow="Autonomy levels" title="You decide how much freedom she has — per person" desc="Three simple levels. Set them once per contact; Sia applies them to every message and call.">
        <AutonomyDiagram />
      </Section>

      {/* MEMORY */}
      <Section id="memory" eyebrow="Memory & Ask Sia" title={<>Ask about <span className="text-brand-600">anyone, anytime</span></>} desc="Every chat, call transcript, meeting and promise goes into Sia's memory. Ask in plain Hinglish — she answers with sources you can click.">
        <MemoryPipeline />
        <div className="mx-auto mt-10 max-w-2xl rounded-3xl border border-line bg-white p-5 shadow-lift">
          <div className="flex justify-end">
            <p className="rounded-3xl rounded-br-lg bg-ink-900 px-4 py-2.5 text-sm text-white">Aaj kisse baat hui?</p>
          </div>
          <div className="mt-4 flex gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-white">
              <Sparkles size={14} />
            </span>
            <div className="rounded-3xl rounded-tl-lg bg-cream-100 px-4 py-3 text-[13.5px] leading-relaxed text-ink-800">
              Aaj <b>6 logon</b> se baat hui — 14 WhatsApp messages aur 2 calls:
              <ul className="mt-1.5 space-y-1">
                <li>• <b>Rahul Mehta</b> — wants to move the pilot review; waiting on you</li>
                <li>• <b>Karan Malhotra</b> (call, 5:18) — wants an on-site demo in Gurgaon</li>
                <li>• <b>Neha Kapoor</b> — VIP: November MIS before the board call</li>
              </ul>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {["WhatsApp · Rahul", "Call · Karan", "WhatsApp · Neha"].map((s) => (
                  <span key={s} className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[11px] font-medium text-ink-600">{s}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Section>

      {/* DAILY RHYTHM */}
      <Section eyebrow="A day with Sia" title="Your day, on rhythm" desc="Sia works on a calm, predictable schedule — so you always know when you'll hear from her.">
        <DailyRhythm />
      </Section>

      {/* INTEGRATIONS */}
      <Section eyebrow="Built on your stack" title="Plugs into what you already run" desc="WhatsApp through your self-hosted WhatsAppX, voice through Agni, scheduling through Google Calendar, and an AI brain that understands every chat and call.">
        <IntegrationHub />
      </Section>

      {/* SAFETY */}
      <Section id="safety" eyebrow="Safety & trust" title="Powerful, but never out of line">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SAFETY.map((s) => (
            <div key={s.title} className="flex gap-4 rounded-2xl border border-line bg-white p-5 shadow-soft">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink-950 text-brand-400">
                <s.icon size={18} />
              </span>
              <div>
                <p className="font-semibold text-ink-900">{s.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-ink-600">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* ROADMAP + COMING SOON */}
      <Section dark eyebrow="Roadmap" title="Where Sia goes next">
        <div className="grid gap-3 md:grid-cols-5">
          {PHASES.map((p, i) => (
            <div key={p.n} className={`rounded-2xl p-5 ring-1 ${i < 4 ? "bg-white/[0.06] ring-white/10" : "bg-brand-500/15 ring-brand-400/30"}`}>
              <p className="font-mono text-xs text-brand-400">PHASE {p.n}</p>
              <p className="mt-2 font-semibold text-white">{p.title}</p>
              <p className="mt-1 text-xs text-ink-400">{p.sub}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SOON.map((s) => (
            <div key={s.title} className="rounded-2xl border border-dashed border-white/20 p-5">
              <s.icon size={20} className="text-brand-400" />
              <p className="mt-3 font-semibold text-white">{s.title}</p>
              <p className="mt-1 text-sm text-ink-400">{s.desc}</p>
              <span className="mt-3 inline-block rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink-300">Coming soon</span>
            </div>
          ))}
        </div>
      </Section>

      {/* CTA */}
      <section className="py-20">
        <div className="mx-auto max-w-4xl px-5">
          <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 p-10 text-center text-white shadow-lift md:p-14">
            <div className="dot-grid absolute inset-0 opacity-20" />
            <div className="relative">
              <Brain size={36} className="mx-auto text-brand-200" />
              <h2 className="mt-4 font-display text-3xl font-semibold md:text-5xl">Meet Sia. Get your day back.</h2>
              <p className="mx-auto mt-4 max-w-lg text-brand-100">Explore the live demo — approve a decision, watch Sia make a call, or ask what happened today.</p>
              <Link href="/" className="mt-8 inline-flex h-12 items-center gap-2 rounded-2xl bg-white px-7 font-semibold text-brand-700 hover:bg-cream-100">
                Open the demo <ArrowRight size={16} />
              </Link>
            </div>
          </div>
          <p className="mt-8 text-center text-xs text-ink-400">Sia · AI Secretary demo · built on WhatsAppX & Agni</p>
        </div>
      </section>
    </div>
  );
}
