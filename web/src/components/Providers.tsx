"use client";

import { useEffect, type ReactNode } from "react";
import { CheckCircle2, Info, Sparkles, X } from "lucide-react";
import { connectSia, useSia } from "@/lib/store";
import { SiaMark } from "./ui";
import { cn } from "@/lib/utils";

/** Connects to Sia's server (state + live stream), then renders children. */
export function Hydrate({ children }: { children: ReactNode }) {
  const ready = useSia((s) => s.ready);
  useEffect(() => connectSia(), []);
  if (!ready)
    return (
      <div className="grid min-h-screen place-items-center bg-cream-50">
        <div className="flex flex-col items-center gap-3">
          <SiaMark size={48} pulse />
          <p className="font-display text-sm text-ink-500">Sia is getting your day ready…</p>
        </div>
      </div>
    );
  return <>{children}</>;
}

export function Toaster() {
  const toasts = useSia((s) => s.toasts);
  const dismiss = useSia((s) => s.dismissToast);
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-2">
      {toasts.slice(-4).map((t) => (
        <ToastItem key={t.id} id={t.id} title={t.title} body={t.body} tone={t.tone} onClose={dismiss} />
      ))}
    </div>
  );
}

function ToastItem({ id, title, body, tone, onClose }: { id: string; title: string; body?: string; tone: "brand" | "success" | "info"; onClose: (id: string) => void }) {
  useEffect(() => {
    const t = setTimeout(() => onClose(id), 5200);
    return () => clearTimeout(t);
  }, [id, onClose]);
  const Icon = tone === "success" ? CheckCircle2 : tone === "brand" ? Sparkles : Info;
  return (
    <div className="pointer-events-auto animate-fade-up flex items-start gap-3 rounded-2xl border border-line bg-white/95 p-3.5 shadow-lift backdrop-blur">
      <span
        className={cn(
          "grid h-8 w-8 shrink-0 place-items-center rounded-xl",
          tone === "success" ? "bg-emerald-50 text-emerald-600" : tone === "brand" ? "bg-brand-500 text-white" : "bg-cream-100 text-ink-600",
        )}
      >
        <Icon size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink-900">{title}</p>
        {body && <p className="mt-0.5 text-xs leading-relaxed text-ink-600">{body}</p>}
      </div>
      <button onClick={() => onClose(id)} className="text-ink-400 hover:text-ink-700 cursor-pointer">
        <X size={14} />
      </button>
    </div>
  );
}
