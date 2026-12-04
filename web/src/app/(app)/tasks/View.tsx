"use client";

import { useState } from "react";
import { Bot, Check, MessageCircle, Phone, Plus, Trash2, User, Users } from "lucide-react";
import { useSia } from "@/lib/store";
import type { Task, TaskStatus } from "@/lib/types";
import { cn, when } from "@/lib/utils";
import { Avatar, Badge, Button, PageHeader } from "@/components/ui";

const COLS: { id: TaskStatus; label: string; hint: string }[] = [
  { id: "todo", label: "To do", hint: "Captured from chats, calls & you" },
  { id: "doing", label: "In progress", hint: "Someone's on it" },
  { id: "done", label: "Done", hint: "Closed loops" },
];

const ASSIGNEE = {
  me: { label: "You", icon: User, tone: "ink" as const },
  sia: { label: "Sia", icon: Bot, tone: "brand" as const },
  them: { label: "Them", icon: Users, tone: "blue" as const },
};

const SOURCE = { call: Phone, whatsapp: MessageCircle, owner: User, sia: Bot };

export function TasksPage() {
  const tasks = useSia((s) => s.tasks);
  const addTask = useSia((s) => s.addTask);
  const [title, setTitle] = useState("");
  const [assignee, setAssignee] = useState<Task["assignee"]>("me");
  const [filter, setFilter] = useState<"all" | Task["assignee"]>("all");
  const shown = tasks.filter((t) => filter === "all" || t.assignee === filter);

  return (
    <div>
      <PageHeader
        eyebrow="Promises & follow-ups"
        title="Tasks"
        desc="Sia pulls tasks out of every chat and call — what you promised, what others promised you — and chases them so nothing slips."
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            addTask({ title: title.trim(), assignee, source: "owner" });
            setTitle("");
          }}
          className="flex min-w-0 w-full flex-1 basis-80 items-center gap-2 rounded-2xl border border-line bg-white p-1.5 pl-4 shadow-soft focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-100"
        >
          <Plus size={16} className="text-brand-500" />
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task… e.g. Send proposal to Karan by Friday" className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none" />
          <select value={assignee} onChange={(e) => setAssignee(e.target.value as Task["assignee"])} className="h-9 rounded-xl bg-cream-100 px-2 text-xs font-medium outline-none">
            <option value="me">For me</option>
            <option value="sia">For Sia</option>
            <option value="them">Waiting on them</option>
          </select>
          <Button variant="primary" size="sm" type="submit">
            Add
          </Button>
        </form>
        <div className="flex rounded-xl bg-white p-1 shadow-soft ring-1 ring-line">
          {(["all", "me", "sia", "them"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn("rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer", filter === f ? "bg-ink-900 text-white" : "text-ink-600 hover:text-ink-900")}
            >
              {f === "all" ? "All" : ASSIGNEE[f].label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {COLS.map((col) => {
          const list = shown.filter((t) => t.status === col.id);
          return (
            <div key={col.id} className="rounded-2xl bg-cream-100/70 p-3 ring-1 ring-line">
              <div className="mb-3 flex items-center justify-between px-1">
                <div>
                  <p className="font-display font-semibold text-ink-900">
                    {col.label} <span className="ml-1 text-sm text-ink-400">{list.length}</span>
                  </p>
                  <p className="text-[11px] text-ink-500">{col.hint}</p>
                </div>
              </div>
              <div className="space-y-2">
                {list.map((t) => (
                  <TaskCard key={t.id} t={t} />
                ))}
                {!list.length && <p className="rounded-xl border border-dashed border-line py-6 text-center text-xs text-ink-400">Nothing here</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TaskCard({ t }: { t: Task }) {
  const contact = useSia((s) => s.contacts.find((c) => c.id === t.contactId));
  const setStatus = useSia((s) => s.setTaskStatus);
  const del = useSia((s) => s.deleteTask);
  const A = ASSIGNEE[t.assignee];
  const Src = SOURCE[t.source];
  const overdue = t.due && t.status !== "done" && new Date(t.due) < new Date();
  const next: Record<TaskStatus, TaskStatus> = { todo: "doing", doing: "done", done: "todo" };

  return (
    <div className="group animate-fade-up rounded-xl border border-line bg-white p-3 shadow-sm transition-shadow hover:shadow-soft">
      <div className="flex items-start gap-2.5">
        <button
          onClick={() => setStatus(t.id, t.status === "done" ? "todo" : "done")}
          className={cn(
            "mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md border-2 transition-colors cursor-pointer",
            t.status === "done" ? "border-brand-500 bg-brand-500 text-white" : "border-ink-300 hover:border-brand-400",
          )}
        >
          {t.status === "done" && <Check size={11} strokeWidth={3} />}
        </button>
        <div className="min-w-0 flex-1">
          <p className={cn("text-[13.5px] font-medium leading-snug", t.status === "done" ? "text-ink-400 line-through" : "text-ink-900")}>{t.title}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {t.priority === "high" && t.status !== "done" && <Badge tone="red">High</Badge>}
            <Badge tone={A.tone}>
              <A.icon size={10} /> {A.label}
            </Badge>
            {t.due && <span className={cn("text-[11px]", overdue ? "font-medium text-rose-600" : "text-ink-500")}>{when(t.due)}</span>}
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] text-ink-400">
              {contact && <Avatar contact={contact} size={16} />}
              <Src size={10} /> {contact ? contact.name.split(" ")[0] : "You"}
            </span>
            <span className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
              {t.status !== "done" && (
                <button onClick={() => setStatus(t.id, next[t.status])} className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-brand-600 hover:bg-brand-50 cursor-pointer">
                  {t.status === "todo" ? "Start →" : "Done →"}
                </button>
              )}
              <button onClick={() => del(t.id)} className="rounded-md p-1 text-ink-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer">
                <Trash2 size={12} />
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
