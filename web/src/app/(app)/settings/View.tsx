"use client";

import { Bell, CalendarClock, CalendarDays, Plus, Trash2, Cpu, MessageCircle, Moon, Phone, PlugZap, Power, ShieldCheck } from "lucide-react";
import { useSia } from "@/lib/store";
import type { Autonomy, Availability } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AUTONOMY, Badge, Button, Card, CardHeader, PageHeader } from "@/components/ui";

export function SettingsPage() {
  const settings = useSia((s) => s.settings);
  const update = useSia((s) => s.updateSettings);
  const toggle = useSia((s) => s.toggleSia);
  const reset = useSia((s) => s.reset);
  const ig = useSia((s) => s.integrations);
  const online = useSia((s) => s.online);

  const field = (label: string, key: keyof typeof settings, type = "time") => (
    <label className="flex items-center justify-between gap-4 py-2.5">
      <span className="text-sm text-ink-700">{label}</span>
      <input
        type={type}
        value={String(settings[key])}
        onChange={(e) => update({ [key]: type === "number" ? Number(e.target.value) : e.target.value })}
        className="h-9 w-32 rounded-lg border border-line bg-cream-50 px-2.5 text-sm outline-none focus:border-brand-400"
      />
    </label>
  );

  return (
    <div>
      <PageHeader eyebrow="Rules & connections" title="Settings" desc="How Sia behaves when you're not looking." />
      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader title="Kill switch" icon={<Power size={15} />} />
          <div className="flex items-center justify-between gap-4 px-5 pb-5">
            <p className="text-sm text-ink-600">Pause every outgoing message and call instantly. You can also send “STOP” to Sia on WhatsApp.</p>
            <Button variant={settings.siaActive ? "danger" : "primary"} onClick={toggle}>
              {settings.siaActive ? "Pause Sia" : "Resume Sia"}
            </Button>
          </div>
        </Card>

        <Card>
          <CardHeader title="Default for new contacts" icon={<ShieldCheck size={15} />} />
          <div className="grid grid-cols-3 gap-2 px-5 pb-5">
            {(Object.keys(AUTONOMY) as Autonomy[]).map((a) => (
              <button
                key={a}
                onClick={() => update({ defaultAutonomy: a })}
                className={cn(
                  "rounded-xl border p-3 text-left transition-all cursor-pointer",
                  settings.defaultAutonomy === a ? "border-brand-400 bg-brand-50 ring-2 ring-brand-100" : "border-line hover:bg-cream-100",
                )}
              >
                <p className="text-sm font-semibold text-ink-900">{AUTONOMY[a].label}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-ink-500">{AUTONOMY[a].desc}</p>
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Quiet hours & limits" icon={<Moon size={15} />} sub="No calls or messages go out in quiet hours unless urgent" />
          <div className="divide-y divide-line px-5 pb-3">
            {field("Quiet hours start", "quietStart")}
            {field("Quiet hours end", "quietEnd")}
            {field("Max calls per day", "maxCallsPerDay", "number")}
          </div>
        </Card>

        <AvailabilityCard av={settings.availability} onChange={(availability) => update({ availability })} />

        <Card>
          <CardHeader title="Briefings" icon={<Bell size={15} />} sub="Delivered to your WhatsApp “Message yourself” chat" />
          <div className="divide-y divide-line px-5 pb-3">
            {field("Morning briefing", "briefingTime")}
            {field("Evening digest", "digestTime")}
            <label className="flex items-center justify-between gap-4 py-2.5">
              <span className="text-sm text-ink-700">Message signature</span>
              <input
                value={settings.signature}
                onChange={(e) => update({ signature: e.target.value })}
                className="h-9 w-56 rounded-lg border border-line bg-cream-50 px-2.5 text-sm outline-none focus:border-brand-400"
              />
            </label>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Live mode"
            icon={<PlugZap size={15} />}
            sub={online ? "Connected to Sia's server — changes sync live across tabs" : "Reconnecting to Sia's server…"}
          />
          <div className="flex flex-col gap-4 px-5 pb-5">
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-cream-50 p-4">
              <div>
                <p className="font-semibold text-ink-900">Use real calls & WhatsApp</p>
                <p className="text-sm text-ink-600">
                  When on, Sia places real calls through Agni and sends real WhatsApp messages through WhatsAppX wherever they&apos;re configured. Anything
                  not configured keeps running as a simulation.
                </p>
              </div>
              <button
                role="switch"
                aria-checked={settings.live}
                aria-label="Use real calls and WhatsApp"
                onClick={() => update({ live: !settings.live })}
                className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer", settings.live ? "bg-brand-500" : "bg-ink-200")}
              >
                <span className={cn("absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all", settings.live ? "left-6" : "left-1")} />
              </button>
            </div>

            <div className={cn("rounded-2xl border p-4 text-sm", ig.testPhone.set && !ig.testPhone.e164 ? "border-red-200 bg-red-50 text-red-800" : "border-line text-ink-700")}>
              <p className="font-semibold">Test safety (SIA_TEST_PHONE)</p>
              {!ig.testPhone.set ? (
                <p className="mt-0.5">Off: real calls and messages go to the contact&apos;s own number. Seeded demo contacts are never called.</p>
              ) : ig.testPhone.e164 ? (
                <p className="mt-0.5">
                  On: every real call and WhatsApp goes only to <b className="font-mono">{ig.testPhone.e164}</b>, whichever contact you pick.
                </p>
              ) : (
                <p className="mt-0.5">
                  The number in .env.local isn&apos;t a valid phone, so nothing real is sent. Fix it (10 digits, e.g. 98XXXXXXXX) and restart the server.
                </p>
              )}
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <Integration
                icon={Phone}
                name="Agni Voice"
                desc="Real outbound calls from Sia's agent, with transcript, recording and post-call analysis."
                ok={ig.agni.ready && settings.live}
                status={ig.agni.ready ? (settings.live ? "Live" : "Ready (live mode off)") : "Simulated"}
                detail={ig.agni.ready ? `From ${ig.agni.from} · agent ${ig.agni.agentId?.slice(0, 8)}…` : ig.agni.reason}
              />
              <Integration
                icon={MessageCircle}
                name="WhatsAppX"
                desc="Real WhatsApp send + live inbound messages from your linked number."
                ok={ig.whatsapp.ready && ig.whatsapp.connected && settings.live}
                status={!ig.whatsapp.ready ? "Simulated" : ig.whatsapp.connected ? (settings.live ? "Live" : "Connected (live mode off)") : "Connecting…"}
                detail={ig.whatsapp.ready ? ig.whatsapp.error ?? "Listening for new messages" : ig.whatsapp.reason}
              />
              <Integration
                icon={Cpu}
                name="Claude"
                desc="Writes WhatsApp replies and answers your questions in Ask Sia."
                ok={ig.llm}
                status={ig.llm ? "Live" : "Built-in rules"}
                detail={ig.llm ? "claude-opus-5-5" : "ANTHROPIC_API_KEY not set: Sia uses templates and the local Q&A engine"}
              />
              <Integration icon={CalendarDays} name="Google Calendar" desc="Free/busy, create & update events, send invites." ok={false} status="Next step" detail="Sia's own calendar for now" />
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between gap-4 p-5">
            <div>
              <p className="font-semibold text-ink-900">Reset data</p>
              <p className="text-sm text-ink-500">Restore the starting demo data. Real calls and messages already made are removed from this app (not from Agni or WhatsApp).</p>
            </div>
            <Button
              onClick={() => {
                if (confirm("Reset all data in Sia to the starting demo?")) reset();
              }}
            >
              Reset data
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Integration({ icon: Icon, name, desc, ok, status, detail }: { icon: typeof Phone; name: string; desc: string; ok: boolean; status: string; detail?: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-line p-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
        <Icon size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-ink-900">{name}</p>
          <Badge tone={ok ? "green" : "amber"} dot>
            {status}
          </Badge>
        </div>
        <p className="mt-0.5 text-xs text-ink-600">{desc}</p>
        {detail && <p className="mt-1.5 break-words font-mono text-[10.5px] text-ink-500">{detail}</p>}
      </div>
    </div>
  );
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function AvailabilityCard({ av, onChange }: { av: Availability; onChange: (a: Availability) => void }) {
  const set = (p: Partial<Availability>) => onChange({ ...av, ...p });
  const input = "h-9 rounded-lg border border-line bg-cream-50 px-2.5 text-sm outline-none focus:border-brand-400";
  const num = (label: string, key: "meetingMins" | "bufferMins" | "minNoticeHours", unit: string, step: number) => (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-ink-500">{label}</span>
      <span className="flex items-center gap-1.5">
        <input type="number" min={0} step={step} value={av[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} className={cn(input, "w-20")} />
        <span className="text-xs text-ink-500">{unit}</span>
      </span>
    </label>
  );
  return (
    <Card className="lg:col-span-2">
      <CardHeader
        title="Availability"
        icon={<CalendarClock size={15} />}
        sub="Sia only offers meeting times inside these hours, skipping anything already on your calendar"
      />
      <div className="space-y-5 px-5 pb-5">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-500">Working days</p>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((d, i) => {
              const on = av.days.includes(i);
              return (
                <button
                  key={d}
                  aria-pressed={on}
                  onClick={() => set({ days: on ? av.days.filter((x) => x !== i) : [...av.days, i].sort() })}
                  className={cn(
                    "h-9 w-14 rounded-xl border text-sm font-medium transition-all cursor-pointer",
                    on ? "border-brand-400 bg-brand-500 text-white shadow-soft" : "border-line bg-white text-ink-500 hover:bg-cream-100",
                  )}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-500">Meeting hours (every working day)</p>
          <div className="flex flex-wrap gap-2">
            {av.windows.map((w, i) => (
              <div key={i} className="flex items-center gap-1.5 rounded-xl border border-line bg-white p-1.5">
                <input
                  type="time"
                  aria-label="From"
                  value={w.start}
                  onChange={(e) => set({ windows: av.windows.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)) })}
                  className={input}
                />
                <span className="text-xs text-ink-400">to</span>
                <input
                  type="time"
                  aria-label="To"
                  value={w.end}
                  onChange={(e) => set({ windows: av.windows.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)) })}
                  className={input}
                />
                <button
                  aria-label="Remove time range"
                  disabled={av.windows.length === 1}
                  onClick={() => set({ windows: av.windows.filter((_, j) => j !== i) })}
                  className="grid h-9 w-9 place-items-center rounded-lg text-ink-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <Button onClick={() => set({ windows: [...av.windows, { start: "17:00", end: "19:00" }] })}>
              <Plus size={14} /> Add time range
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-6">
          {num("Meeting length", "meetingMins", "min", 15)}
          {num("Gap around meetings", "bufferMins", "min", 5)}
          {num("Earliest offer", "minNoticeHours", "hours from now", 1)}
        </div>
      </div>
    </Card>
  );
}
