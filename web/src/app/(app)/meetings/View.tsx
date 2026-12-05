"use client";

import { useState } from "react";
import { CalendarDays, MapPin, Phone, Sparkles, Users, Video } from "lucide-react";
import { useSia } from "@/lib/store";
import type { Meeting } from "@/lib/types";
import { cn, isSameDay, istParts, startOfDay, time, TZ, when } from "@/lib/utils";
import { GiveJob } from "@/components/Agent";
import { Avatar, Badge, Card, CardHeader, PageHeader } from "@/components/ui";

const START = 7;
const END = 20;
const ROW = 46;

const MODE_ICON = { video: Video, phone: Phone, in_person: MapPin };

export function MeetingsPage() {
  const allMeetings = useSia((s) => s.meetings);
  const meetings = allMeetings.filter((m) => m.status !== "cancelled");
  const contacts = useSia((s) => s.contacts);
  const [sel, setSel] = useState<Meeting | null>(null);

  const days = Array.from({ length: 7 }).map((_, i) => {
    return new Date(+startOfDay(new Date()) + i * 86_400_000); // IST midnight, no DST in India
  });
  const now = new Date();
  const nowParts = istParts(now);
  const nowTop = (nowParts.h + nowParts.min / 60 - START) * ROW;
  const upcoming = meetings.filter((m) => new Date(m.end) > now).sort((a, b) => +new Date(a.start) - +new Date(b.start));
  const selected = sel ? meetings.find((m) => m.id === sel.id) ?? null : null;

  return (
    <div>
      <PageHeader
        eyebrow="Calendar · Google Calendar sync"
        title="Meetings"
        desc="Sia finds slots, proposes them on call or WhatsApp, handles counter-offers, books the invite and reminds everyone on the day."
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_340px] [&>*]:min-w-0">
        <Card className="overflow-hidden">
          <div className="scroll-thin overflow-x-auto">
            <div className="min-w-[760px]">
              <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-line bg-cream-50">
                <div />
                {days.map((d, i) => (
                  <div key={i} className={cn("px-2 py-3 text-center", i === 0 && "bg-brand-50")}>
                    <p className={cn("text-[11px] font-semibold uppercase tracking-wider", i === 0 ? "text-brand-600" : "text-ink-500")}>
                      {d.toLocaleDateString("en-IN", { timeZone: TZ, weekday: "short" })}
                    </p>
                    <p className={cn("font-display text-xl font-semibold", i === 0 ? "text-brand-600" : "text-ink-900")}>{istParts(d).d}</p>
                  </div>
                ))}
              </div>
              <div className="relative grid grid-cols-[56px_repeat(7,1fr)]" style={{ height: (END - START) * ROW }}>
                <div>
                  {Array.from({ length: END - START }).map((_, h) => (
                    <div key={h} className="relative pr-2 text-right text-[10.5px] text-ink-400" style={{ height: ROW }}>
                      <span className="relative -top-2">{((START + h) % 12 || 12) + (START + h < 12 ? "am" : "pm")}</span>
                    </div>
                  ))}
                </div>
                {days.map((d, di) => (
                  <div key={di} className={cn("relative border-l border-line", di === 0 && "bg-brand-50/30")}>
                    {Array.from({ length: END - START }).map((_, h) => (
                      <div key={h} className="border-b border-dashed border-line/70" style={{ height: ROW }} />
                    ))}
                    {meetings
                      .filter((m) => isSameDay(new Date(m.start), d))
                      .map((m) => {
                        const s = new Date(m.start);
                        const e = new Date(m.end);
                        const sp = istParts(s);
                        const top = (sp.h + sp.min / 60 - START) * ROW;
                        const h = Math.max(((+e - +s) / 3600000) * ROW - 3, 22);
                        const Icon = MODE_ICON[m.mode];
                        return (
                          <button
                            key={m.id}
                            onClick={() => setSel(m)}
                            className={cn(
                              "absolute inset-x-1 overflow-hidden rounded-lg px-2 py-1 text-left text-[11px] leading-tight transition-all hover:z-10 hover:shadow-lift cursor-pointer",
                              m.status === "proposed"
                                ? "border border-dashed border-brand-400 bg-white text-brand-700"
                                : m.arrangedBy === "sia"
                                  ? "bg-gradient-to-br from-brand-500 to-brand-600 text-white shadow-sm"
                                  : "bg-ink-900 text-cream-50",
                              selected?.id === m.id && "ring-2 ring-brand-300 ring-offset-1",
                            )}
                            style={{ top, height: h }}
                          >
                            <p className="flex items-center gap-1 font-semibold">
                              <Icon size={10} className="shrink-0" />
                              <span className="truncate">{m.title}</span>
                            </p>
                            {h > 30 && <p className="truncate opacity-80">{time(m.start)}</p>}
                          </button>
                        );
                      })}
                    {di === 0 && nowTop > 0 && nowTop < (END - START) * ROW && (
                      <div className="absolute inset-x-0 z-10 flex items-center" style={{ top: nowTop }}>
                        <span className="-ml-1 h-2.5 w-2.5 rounded-full bg-brand-500" />
                        <span className="h-0.5 flex-1 bg-brand-500" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-4 border-t border-line px-5 py-3 text-xs text-ink-600">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-brand-500" /> Arranged by Sia</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-ink-900" /> Added by you</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-dashed border-brand-400" /> Proposed, awaiting confirmation</span>
          </div>
        </Card>

        <div className="space-y-4">
          {selected ? (
            <Card className="animate-fade-up">
              <div className="rounded-t-2xl bg-gradient-to-br from-brand-500 to-brand-700 p-5 text-white">
                <Badge tone={selected.status === "proposed" ? "amber" : "green"}>{selected.status}</Badge>
                <p className="mt-2 font-display text-xl font-semibold">{selected.title}</p>
                <p className="text-sm text-brand-100">{when(selected.start)} – {time(selected.end)}</p>
              </div>
              <div className="space-y-3 p-5 text-sm">
                <p className="flex items-center gap-2 text-ink-700"><MapPin size={14} className="text-brand-500" /> {selected.location}</p>
                <div className="flex items-center gap-2">
                  <Users size={14} className="text-brand-500" />
                  {selected.contactIds.map((id) => {
                    const c = contacts.find((x) => x.id === id);
                    return (
                      <span key={id} className="flex items-center gap-1.5 text-ink-700">
                        <Avatar contact={c} size={22} /> {c?.name}
                      </span>
                    );
                  })}
                  {!selected.contactIds.length && <span className="text-ink-500">Just you</span>}
                </div>
                {selected.notes && <p className="rounded-xl bg-cream-100 p-3 text-[13px] text-ink-700">📝 {selected.notes}</p>}
                <p className="flex items-center gap-1.5 text-xs text-ink-500">
                  <Sparkles size={12} className="text-brand-500" />
                  {selected.arrangedBy === "sia" ? "Arranged by Sia · reminder goes out 2h before" : "Added by you"}
                </p>
              </div>
            </Card>
          ) : (
            <Card>
              <CardHeader title="Coming up" icon={<CalendarDays size={15} />} />
              <ul className="space-y-1 px-3 pb-4">
                {upcoming.slice(0, 7).map((m) => {
                  const c = contacts.find((x) => x.id === m.contactIds[0]);
                  return (
                    <li key={m.id}>
                      <button onClick={() => setSel(m)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-cream-100 cursor-pointer">
                        {c ? <Avatar contact={c} size={32} /> : <span className="grid h-8 w-8 place-items-center rounded-full bg-cream-200 text-ink-500"><CalendarDays size={14} /></span>}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-semibold text-ink-900">{m.title}</p>
                          <p className="text-[11px] text-ink-500">{when(m.start)}</p>
                        </div>
                        {m.status === "proposed" && <Badge tone="amber">Proposed</Badge>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
          <div>
            <p className="mb-2 font-display text-sm font-semibold text-ink-900">Ask Sia to set one up</p>
            <GiveJob />
          </div>
        </div>
      </div>
    </div>
  );
}
