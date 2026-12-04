"use client";

import Link from "next/link";
import { useState } from "react";
import { Brain, Check, MessageCircle, Pencil, Phone, Plus, Search, Trash2, X } from "lucide-react";
import { useSia } from "@/lib/store";
import type { Contact } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AUTONOMY, Avatar, AutonomyBadge, Badge, Button, PageHeader } from "@/components/ui";

const REL_TONE = { client: "brand", team: "green", vendor: "blue", investor: "violet", family: "red", network: "amber", advisor: "muted", prospect: "amber" } as const;

export function ContactsPage() {
  const contacts = useSia((s) => s.contacts);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const list = contacts.filter((c) => !q || `${c.name} ${c.company} ${c.role}`.toLowerCase().includes(q.toLowerCase()));
  const sel = contacts.find((c) => c.id === open);

  return (
    <div>
      <PageHeader
        eyebrow="People & memory"
        title="Contacts"
        desc="Everyone Sia talks to, what she remembers about them, and how much freedom she has with each person."
        actions={
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 shadow-soft">
              <Search size={14} className="text-ink-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" className="h-10 w-40 bg-transparent text-sm outline-none" />
            </div>
            <Button variant="primary" onClick={() => setAdding((v) => !v)}>
              <Plus size={14} /> Add contact
            </Button>
          </div>
        }
      />

      {adding && <AddContact onDone={() => setAdding(false)} />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {list.map((c) => (
          <button
            key={c.id}
            onClick={() => setOpen(c.id)}
            className="group rounded-2xl border border-line bg-white p-5 text-left shadow-soft transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lift cursor-pointer"
          >
            <div className="flex items-start justify-between">
              <Avatar contact={c} size={48} />
              <AutonomyBadge a={c.autonomy} />
            </div>
            <p className="mt-3 font-display text-[17px] font-semibold text-ink-900">{c.name}</p>
            <p className="text-xs text-ink-500">
              {[c.role, c.company].filter(Boolean).join(" · ") || c.phone}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {c.demo && <Badge>Demo</Badge>}
              <Badge tone={REL_TONE[c.relation]}>{c.relation}</Badge>
              <Badge>{c.language}</Badge>
              {c.prefersCalls && <Badge tone="blue">Prefers calls</Badge>}
            </div>
            {c.facts[0] ? (
              <p className="mt-3 line-clamp-2 text-[12.5px] leading-relaxed text-ink-600">💡 {c.facts[0]}</p>
            ) : (
              <p className="mt-3 text-[12.5px] text-ink-400">{c.phone}</p>
            )}
          </button>
        ))}
      </div>

      {sel && <ContactDrawer c={sel} onClose={() => setOpen(null)} />}
    </div>
  );
}

function ContactDrawer({ c, onClose }: { c: Contact; onClose: () => void }) {
  const setAutonomy = useSia((s) => s.setAutonomy);
  const del = useSia((s) => s.deleteContact);
  const start = useSia((s) => s.startJob);
  const allCalls = useSia((s) => s.calls);
  const calls = allCalls.filter((x) => x.contactId === c.id);
  const msgs = useSia((s) => {
    const t = s.threads.find((x) => x.contactId === c.id);
    return s.messages.filter((m) => m.threadId === t?.id).length;
  });
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-ink-950/30 backdrop-blur-[2px]" onClick={onClose}>
      <div className="h-full w-full max-w-md animate-fade-up overflow-y-auto bg-cream-50 shadow-lift" onClick={(e) => e.stopPropagation()}>
        <div className="relative bg-gradient-to-br from-brand-500 to-brand-700 p-6 pb-16 text-white">
          <button onClick={onClose} className="absolute top-4 right-4 grid h-8 w-8 place-items-center rounded-full bg-white/15 hover:bg-white/25 cursor-pointer">
            <X size={15} />
          </button>
          <p className="text-xs uppercase tracking-wider text-brand-100">{c.relation}</p>
        </div>
        <div className="-mt-12 px-6">
          <Avatar contact={c} size={80} ring />
          <h2 className="mt-3 font-display text-2xl font-semibold text-ink-950">{c.name}</h2>
          {(c.role || c.company) && <p className="text-sm text-ink-600">{[c.role, c.company].filter(Boolean).join(" · ")}</p>}
          <PhoneEdit c={c} />

          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="primary" onClick={() => start(c.id, "follow_up")}>
              <Phone size={14} /> Sia, call
            </Button>
            <Link href={`/inbox?c=${c.id}`}>
              <Button className="w-full">
                <MessageCircle size={14} /> Open chat
              </Button>
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-white p-3 ring-1 ring-line">
              <p className="font-display text-xl font-semibold">{msgs}</p>
              <p className="text-[11px] text-ink-500">WhatsApp messages</p>
            </div>
            <div className="rounded-xl bg-white p-3 ring-1 ring-line">
              <p className="font-display text-xl font-semibold">{calls.length}</p>
              <p className="text-[11px] text-ink-500">Calls</p>
            </div>
          </div>

          <div className="mt-6">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-500">Sia&apos;s freedom with {c.name.split(" ")[0]}</p>
            <div className="space-y-2">
              {(["auto", "draft", "never"] as const).map((a) => (
                <button
                  key={a}
                  onClick={() => setAutonomy(c.id, a)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer",
                    c.autonomy === a ? "border-brand-400 bg-white shadow-soft ring-2 ring-brand-100" : "border-line bg-white/50 hover:bg-white",
                  )}
                >
                  <span className={cn("grid h-4 w-4 place-items-center rounded-full border-2", c.autonomy === a ? "border-brand-500" : "border-ink-300")}>
                    {c.autonomy === a && <span className="h-2 w-2 rounded-full bg-brand-500" />}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink-900">{AUTONOMY[a].label}</p>
                    <p className="text-xs text-ink-500">{AUTONOMY[a].desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 pb-8">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-500">
              <Brain size={12} /> Memory
            </p>
            <ul className="space-y-2">
              {c.facts.length === 0 && <li className="text-[13px] text-ink-400">Nothing yet. Sia learns from chats and calls.</li>}
              {c.facts.map((f) => (
                <li key={f} className="rounded-xl bg-white px-3 py-2.5 text-[13px] text-ink-700 ring-1 ring-line">
                  {f}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-ink-400">Learned automatically from chats and calls.</p>
            <button
              onClick={() => {
                if (confirm(`Remove ${c.name} and their chat from Sia?`)) {
                  del(c.id);
                  onClose();
                }
              }}
              className="mt-6 flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
            >
              <Trash2 size={13} /> Delete contact
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AddContact({ onDone }: { onDone: () => void }) {
  const add = useSia((s) => s.addContact);
  const def = useSia((s) => s.settings.defaultAutonomy);
  const [f, setF] = useState({ name: "", phone: "", company: "", role: "", language: "Hinglish" as Contact["language"], autonomy: def });
  const input = "h-10 min-w-0 rounded-xl border border-line bg-cream-50 px-3 text-sm outline-none focus:border-brand-400";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        add(f);
        onDone();
      }}
      className="mb-5 grid animate-fade-up gap-2 rounded-2xl border border-line bg-white p-4 shadow-soft sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_1fr_auto_auto_auto]"
    >
      <input required autoFocus placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={input} />
      <input required placeholder="Phone (98XXXXXXXX)" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className={input} />
      <input placeholder="Company" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} className={input} />
      <input placeholder="Role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} className={input} />
      <select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value as Contact["language"] })} className={input}>
        <option>Hinglish</option>
        <option>English</option>
        <option>Hindi</option>
      </select>
      <select value={f.autonomy} onChange={(e) => setF({ ...f, autonomy: e.target.value as Contact["autonomy"] })} className={input}>
        {(["auto", "draft", "never"] as const).map((a) => (
          <option key={a} value={a}>
            {AUTONOMY[a].label}
          </option>
        ))}
      </select>
      <Button type="submit" variant="primary" className="h-10">
        Add
      </Button>
    </form>
  );
}

function PhoneEdit({ c }: { c: Contact }) {
  const update = useSia((s) => s.updateContact);
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(c.phone);
  if (!edit)
    return (
      <p className="flex items-center gap-2 text-sm text-ink-400">
        {c.phone}
        {c.demo && <span className="text-[11px]">(demo number, never dialled)</span>}
        <button aria-label="Edit phone" onClick={() => setEdit(true)} className="text-ink-400 hover:text-brand-600 cursor-pointer">
          <Pencil size={12} />
        </button>
      </p>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        update(c.id, { phone: v });
        setEdit(false);
      }}
      className="mt-1 flex items-center gap-2"
    >
      <input autoFocus value={v} onChange={(e) => setV(e.target.value)} className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-white px-2 text-sm outline-none focus:border-brand-400" />
      <button aria-label="Save phone" className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500 text-white cursor-pointer">
        <Check size={14} />
      </button>
    </form>
  );
}
