"use client";

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { Autonomy, Contact } from "@/lib/types";
import { cn, initials } from "@/lib/utils";

export function Avatar({ contact, size = 36, ring }: { contact?: Pick<Contact, "name" | "hue"> | null; size?: number; ring?: boolean }) {
  if (!contact) return null;
  return (
    <div
      className={cn("relative shrink-0 grid place-items-center rounded-full font-display font-semibold text-white", ring && "ring-2 ring-white")}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: `linear-gradient(140deg, hsl(${contact.hue} 75% 62%), hsl(${(contact.hue + 25) % 360} 70% 45%))`,
      }}
    >
      {initials(contact.name)}
    </div>
  );
}

export function SiaMark({ size = 36, pulse }: { size?: number; pulse?: boolean }) {
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {pulse && <span className="absolute inset-0 rounded-full bg-brand-400 animate-pulse-ring" />}
      <div
        className="relative grid h-full w-full place-items-center rounded-full bg-gradient-to-br from-brand-400 via-brand-500 to-brand-700 text-white shadow-glow"
        style={{ fontSize: size * 0.42 }}
      >
        <svg viewBox="0 0 24 24" width={size * 0.52} height={size * 0.52} fill="none">
          <path d="M12 2.5c.6 3.9 2.4 5.9 6.5 6.5-4.1.6-5.9 2.6-6.5 6.5-.6-3.9-2.4-5.9-6.5-6.5 4.1-.6 5.9-2.6 6.5-6.5Z" fill="currentColor" />
          <path d="M18.5 14.5c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3Z" fill="currentColor" opacity=".75" />
        </svg>
      </div>
    </div>
  );
}

type Tone = "brand" | "ink" | "green" | "blue" | "red" | "amber" | "violet" | "muted";
const toneCls: Record<Tone, string> = {
  brand: "bg-brand-50 text-brand-700 ring-brand-200/70",
  ink: "bg-ink-900 text-cream-50 ring-ink-900",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
  blue: "bg-sky-50 text-sky-700 ring-sky-200/70",
  red: "bg-rose-50 text-rose-700 ring-rose-200/70",
  amber: "bg-amber-50 text-amber-800 ring-amber-200/70",
  violet: "bg-violet-50 text-violet-700 ring-violet-200/70",
  muted: "bg-cream-100 text-ink-600 ring-line",
};

export function Badge({ tone = "muted", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset", toneCls[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export const AUTONOMY: Record<Autonomy, { label: string; short: string; tone: Tone; desc: string }> = {
  auto: { label: "Auto-reply", short: "Auto", tone: "green", desc: "Sia replies and acts on her own" },
  draft: { label: "Draft first", short: "Draft", tone: "amber", desc: "Sia drafts, you approve before it's sent" },
  never: { label: "Notify only", short: "Notify", tone: "violet", desc: "Sia never replies — only alerts you" },
};

export function AutonomyBadge({ a }: { a: Autonomy }) {
  return (
    <Badge tone={AUTONOMY[a].tone} dot>
      {AUTONOMY[a].short}
    </Badge>
  );
}

export function Card({ className, children, ...rest }: ComponentProps<"div">) {
  return (
    <div className={cn("rounded-2xl border border-line bg-white shadow-soft", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, icon, action, sub }: { title: ReactNode; icon?: ReactNode; action?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand-600">{icon}</span>}
        <div className="min-w-0">
          <h3 className="font-display text-[15px] font-semibold text-ink-900">{title}</h3>
          {sub && <p className="text-xs text-ink-500">{sub}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

type BtnVariant = "primary" | "secondary" | "ghost" | "dark" | "danger";
const btnCls: Record<BtnVariant, string> = {
  primary: "bg-brand-500 text-white hover:bg-brand-600 shadow-glow/40 shadow-sm",
  secondary: "bg-white text-ink-800 ring-1 ring-inset ring-line hover:bg-cream-100",
  ghost: "text-ink-600 hover:bg-cream-100 hover:text-ink-900",
  dark: "bg-ink-900 text-cream-50 hover:bg-ink-800",
  danger: "bg-white text-rose-600 ring-1 ring-inset ring-rose-200 hover:bg-rose-50",
};

export function Button({ variant = "secondary", size = "md", className, ...rest }: ComponentProps<"button"> & { variant?: BtnVariant; size?: "sm" | "md" }) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer",
        size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm",
        btnCls[variant],
        className,
      )}
      {...rest}
    />
  );
}

export function PageHeader({ eyebrow, title, desc, actions }: { eyebrow?: string; title: ReactNode; desc?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">{eyebrow}</p>}
        <h1 className="font-display text-3xl font-semibold text-ink-950 md:text-[34px]">{title}</h1>
        {desc && <p className="mt-1.5 max-w-2xl text-sm text-ink-600">{desc}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Empty({ icon, title, desc }: { icon: ReactNode; title: string; desc?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-500">{icon}</div>
      <p className="font-display font-semibold text-ink-800">{title}</p>
      {desc && <p className="max-w-xs text-sm text-ink-500">{desc}</p>}
    </div>
  );
}

/** tiny markdown: **bold**, _italic_, "- " bullets, paragraphs */
export function Md({ text, className }: { text: string; className?: string }) {
  const inline = (s: string, k: number) => {
    const parts = s.split(/(\*\*[^*]+\*\*|_[^_]+_)/g);
    return parts.map((p, i) =>
      p.startsWith("**") ? (
        <strong key={`${k}-${i}`} className="font-semibold text-ink-950">
          {p.slice(2, -2)}
        </strong>
      ) : p.startsWith("_") && p.endsWith("_") && p.length > 2 ? (
        <em key={`${k}-${i}`} className="text-ink-500 not-italic">
          {p.slice(1, -1)}
        </em>
      ) : (
        p
      ),
    );
  };
  const blocks = text.split(/\n\n+/);
  return (
    <div className={cn("space-y-2.5 text-[14px] leading-relaxed text-ink-800", className)}>
      {blocks.map((b, bi) => {
        const lines = b.split("\n");
        const bullets = lines.filter((l) => l.startsWith("- "));
        const head = lines.filter((l) => !l.startsWith("- "));
        return (
          <div key={bi}>
            {head.map((h, i) => (
              <p key={i}>{inline(h, i)}</p>
            ))}
            {bullets.length > 0 && (
              <ul className="mt-1.5 space-y-1.5">
                {bullets.map((l, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
                    <span>{inline(l.slice(2), i)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-xs font-medium text-brand-600 hover:text-brand-700">
      {children}
    </Link>
  );
}

export function Stat({ label, value, icon, hint, accent }: { label: string; value: ReactNode; icon: ReactNode; hint?: ReactNode; accent?: boolean }) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border p-4 shadow-soft",
        accent ? "border-brand-400 bg-gradient-to-br from-brand-500 to-brand-700 text-white" : "border-line bg-white",
      )}
    >
      <div className="flex items-center justify-between">
        <p className={cn("text-xs font-medium", accent ? "text-brand-100" : "text-ink-500")}>{label}</p>
        <span className={cn("grid h-8 w-8 place-items-center rounded-xl", accent ? "bg-white/15 text-white" : "bg-brand-50 text-brand-600")}>{icon}</span>
      </div>
      <p className={cn("mt-2 font-display text-3xl font-semibold", accent ? "text-white" : "text-ink-950")}>{value}</p>
      {hint && <p className={cn("mt-0.5 text-xs", accent ? "text-brand-100" : "text-ink-500")}>{hint}</p>}
    </div>
  );
}
