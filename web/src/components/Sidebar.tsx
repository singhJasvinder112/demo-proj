"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  Home,
  MessageCircle,
  MessagesSquare,
  Phone,
  RotateCcw,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useSia } from "@/lib/store";
import { cn, OWNER } from "@/lib/utils";
import { SiaMark } from "./ui";

export function useNav() {
  const pending = useSia((s) => s.approvals.filter((a) => a.status === "pending").length);
  const unread = useSia((s) => s.threads.reduce((n, t) => n + t.unread, 0));
  const openTasks = useSia((s) => s.tasks.filter((t) => t.status !== "done" && t.assignee === "me").length);
  return [
    { href: "/", label: "Today", icon: Home },
    { href: "/ask", label: "Ask Sia", icon: MessagesSquare },
    { href: "/approvals", label: "Approvals", icon: ShieldCheck, count: pending, hot: true },
    { href: "/inbox", label: "Inbox", icon: MessageCircle, count: unread },
    { href: "/calls", label: "Calls", icon: Phone },
    { href: "/meetings", label: "Meetings", icon: CalendarDays },
    { href: "/tasks", label: "Tasks", icon: CheckSquare, count: openTasks },
    { href: "/contacts", label: "Contacts", icon: Users },
    { href: "/settings", label: "Settings", icon: Settings },
  ];
}

export function Sidebar() {
  const path = usePathname();
  const nav = useNav();
  const active = useSia((s) => s.settings.siaActive);
  const toggle = useSia((s) => s.toggleSia);
  const reset = useSia((s) => s.reset);

  return (
    <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col bg-ink-950 text-cream-100 lg:flex">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 -left-16 h-64 w-64 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="absolute bottom-10 -right-20 h-52 w-52 rounded-full bg-brand-700/20 blur-3xl" />
      </div>

      <Link href="/" className="relative flex items-center gap-3 px-5 pt-6 pb-7">
        <SiaMark size={36} />
        <div>
          <p className="font-display text-xl font-semibold leading-none text-white">Sia</p>
          <p className="mt-1 text-[11px] text-ink-400">AI Secretary</p>
        </div>
      </Link>

      <nav className="relative flex-1 space-y-0.5 px-3">
        {nav.map((n) => {
          const on = n.href === "/" ? path === "/" : path.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-colors",
                on ? "bg-white/10 text-white" : "text-ink-300 hover:bg-white/5 hover:text-white",
              )}
            >
              <n.icon size={17} className={cn(on ? "text-brand-400" : "text-ink-400 group-hover:text-brand-300")} />
              <span className="flex-1">{n.label}</span>
              {!!n.count && (
                <span className={cn("min-w-5 rounded-full px-1.5 py-0.5 text-center text-[10.5px] font-semibold", n.hot ? "bg-brand-500 text-white" : "bg-white/10 text-ink-300")}>
                  {n.count}
                </span>
              )}
            </Link>
          );
        })}

        <div className="my-3 border-t border-white/10" />
        <Link
          href="/features"
          className="group flex items-center gap-3 rounded-xl border border-brand-500/30 bg-gradient-to-r from-brand-500/15 to-transparent px-3 py-2.5 text-[13.5px] font-medium text-brand-200 hover:from-brand-500/25"
        >
          <BookOpen size={17} className="text-brand-400" />
          <span className="flex-1">All features</span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-400">Tour</span>
        </Link>
      </nav>

      <div className="relative space-y-3 p-4">
        <button
          onClick={toggle}
          className={cn(
            "flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 transition-colors cursor-pointer",
            active ? "bg-emerald-500/10 ring-emerald-400/25" : "bg-rose-500/10 ring-rose-400/30",
          )}
        >
          <span className="relative flex h-2.5 w-2.5">
            {active && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />}
            <span className={cn("relative inline-flex h-2.5 w-2.5 rounded-full", active ? "bg-emerald-400" : "bg-rose-400")} />
          </span>
          <div className="flex-1">
            <p className="text-[13px] font-semibold text-white">{active ? "Sia is on duty" : "Sia is paused"}</p>
            <p className="text-[11px] text-ink-400">{active ? "Tap to pause everything" : "Tap to resume"}</p>
          </div>
          <span className={cn("relative h-5 w-9 rounded-full transition-colors", active ? "bg-emerald-500" : "bg-ink-700")}>
            <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", active ? "left-[18px]" : "left-0.5")} />
          </span>
        </button>

        <div className="flex items-center gap-3 px-1">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-cream-200 to-brand-200 font-display text-sm font-semibold text-ink-900">JS</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-white">{OWNER.name}</p>
            <p className="truncate text-[11px] text-ink-400">{OWNER.company}</p>
          </div>
          <button
            title="Reset demo data"
            onClick={() => {
              if (confirm("Reset all demo data to the starting state?")) reset();
            }}
            className="grid h-8 w-8 place-items-center rounded-lg text-ink-400 hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}

export function MobileNav() {
  const path = usePathname();
  const nav = useNav();
  return (
    <div className="sticky top-0 z-30 border-b border-line bg-cream-50/90 backdrop-blur lg:hidden">
      <div className="flex items-center gap-2 px-4 pt-3">
        <SiaMark size={28} />
        <p className="font-display text-lg font-semibold">Sia</p>
        <Link href="/features" className="ml-auto text-xs font-medium text-brand-600">
          Features →
        </Link>
      </div>
      <div className="scroll-thin flex gap-1 overflow-x-auto px-3 py-2">
        {nav.map((n) => {
          const on = n.href === "/" ? path === "/" : path.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium", on ? "bg-ink-900 text-white" : "text-ink-600 bg-white ring-1 ring-line")}
            >
              <n.icon size={13} />
              {n.label}
              {!!n.count && <span className="rounded-full bg-brand-500 px-1.5 text-[10px] text-white">{n.count}</span>}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
