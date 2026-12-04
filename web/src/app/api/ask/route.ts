import { engine } from "@/server/engine";
import { llmEnabled, runWithTools, type ToolDef } from "@/server/llm";
import { OWNER, uid } from "@/lib/utils";
import type { Contact } from "@/lib/types";

// "Ask Sia" with OpenAI. The model answers from Sia's live data and can ACT
// through tools (send WhatsApp, start a call/meeting job, add a task).
// Without OPENAI_API_KEY the client uses the built-in local engine.

export async function GET() {
  return Response.json({ llm: llmEnabled() });
}

const TOOLS: ToolDef[] = [
  {
    type: "function",
    function: {
      name: "send_whatsapp",
      description: "Send a WhatsApp message from Sia to a contact right now. Use when the owner asks to message / tell / inform someone.",
      parameters: {
        type: "object",
        properties: {
          contact: { type: "string", description: "Contact name (as in the contacts list) or phone number" },
          message: { type: "string", description: "The exact message to send, written as Sia, in the contact's language (Hinglish if unsure)" },
        },
        required: ["contact", "message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "start_job",
      description:
        "Start a job for Sia: 'schedule' = call the person and fix a meeting inside the owner's availability; 'follow_up' = call and get an update; 'reminder' = WhatsApp reminder (respects the contact's autonomy).",
      parameters: {
        type: "object",
        properties: {
          contact: { type: "string", description: "Contact name or phone number" },
          kind: { type: "string", enum: ["schedule", "follow_up", "reminder"] },
          note: { type: "string", description: "Short topic, e.g. 'pricing discussion'" },
        },
        required: ["contact", "kind"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_task",
      description: "Add a task to the owner's task list.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          contact: { type: "string", description: "Optional related contact name" },
          due: { type: "string", description: "Optional due time, ISO 8601 with +05:30" },
          priority: { type: "string", enum: ["high", "med", "low"] },
        },
        required: ["title"],
      },
    },
  },
];

function findContact(contacts: Contact[], q: string): Contact | Contact[] | null {
  const s = q.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  if (digits.length >= 10) return contacts.find((c) => c.phone.replace(/\D/g, "").endsWith(digits.slice(-10))) ?? null;
  const exact = contacts.filter((c) => c.name.toLowerCase() === s);
  if (exact.length === 1) return exact[0];
  const part = contacts.filter((c) => c.name.toLowerCase().split(/\s+/).some((w) => w === s) || c.name.toLowerCase().startsWith(s));
  if (part.length === 1) return part[0];
  if (part.length > 1) return part;
  return null;
}

export async function POST(req: Request) {
  if (!llmEnabled()) return new Response(null, { status: 204 });
  const { question, history } = (await req.json()) as { question: string; history: { role: "user" | "assistant"; content: string }[] };
  const e = engine();
  const snap = e.snapshot();
  const now = new Date();
  // keep the prompt small: recent messages, call transcripts only for the latest calls
  const data = {
    contacts: snap.contacts.map(({ id, name, phone, company, role, relation, autonomy, language, facts }) => ({ id, name, phone, company, role, relation, autonomy, language, facts })),
    threads: snap.threads.map(({ contactId, summary, ownerTookOver }) => ({ contactId, summary, ownerTookOver })),
    messages: snap.messages.slice(-150).map(({ threadId, from, text, at }) => ({ threadId, from, text, at })),
    calls: snap.calls.slice(0, 25).map((c, i) => ({ ...c, transcript: i < 6 ? c.transcript : undefined })),
    meetings: snap.meetings,
    approvals: snap.approvals.filter((a) => a.status === "pending"),
    tasks: snap.tasks.filter((t) => t.status !== "done"),
    availability: snap.settings.availability,
  };
  const actions: string[] = [];

  const exec = async (name: string, a: Record<string, unknown>): Promise<string> => {
    const contacts = e.snapshot().contacts;
    const resolve = (q: unknown): Contact | string => {
      const r = findContact(contacts, String(q ?? ""));
      if (!r) return `ERROR: no contact matches "${q}". Ask the owner for the exact name or phone number.`;
      if (Array.isArray(r)) return `ERROR: "${q}" matches several contacts: ${r.map((c) => c.name).join(", ")}. Ask which one.`;
      return r;
    };
    if (name === "send_whatsapp") {
      let c = resolve(a.contact);
      if (typeof c === "string" && String(a.contact ?? "").replace(/\D/g, "").length >= 10) {
        const id = uid("c");
        e.dispatch("addContact", [{ id, name: String(a.contact), phone: String(a.contact) }]);
        c = e.snapshot().contacts.find((x) => x.id === id) ?? c;
      }
      if (typeof c === "string") return c;
      const res = String(await e.dispatch("siaSend", [c.id, String(a.message ?? "")]));
      actions.push(`WhatsApp → ${c.name}: ${res}`);
      return res;
    }
    if (name === "start_job") {
      const c = resolve(a.contact);
      if (typeof c === "string") return c;
      if (!snap.settings.siaActive) return "NOT STARTED: Sia is paused (kill switch)";
      const kind = ["schedule", "follow_up", "reminder"].includes(String(a.kind)) ? String(a.kind) : "follow_up";
      e.dispatch("startJob", [uid("job"), c.id, kind, a.note ? String(a.note) : undefined]);
      actions.push(`Job ${kind} → ${c.name}`);
      return `STARTED ${kind} job for ${c.name}. It runs in the background; results appear in Calls / Approvals / Meetings.`;
    }
    if (name === "add_task") {
      const c = a.contact ? resolve(a.contact) : null;
      e.dispatch("addTask", [
        {
          title: String(a.title ?? "Task"),
          contactId: c && typeof c !== "string" ? c.id : undefined,
          due: a.due ? new Date(String(a.due)).toISOString() : undefined,
          priority: ["high", "med", "low"].includes(String(a.priority)) ? a.priority : "med",
          source: "owner",
        },
      ]);
      actions.push(`Task: ${a.title}`);
      return "ADDED";
    }
    return `ERROR: unknown tool ${name}`;
  };

  const SYSTEM = `You are Sia, the AI secretary of ${OWNER.name} (founder, ${OWNER.company}, Delhi). The user is ${OWNER.first} himself.
Answer questions about his WhatsApp chats, calls, meetings, tasks and approvals using ONLY the data below.
When he asks you to DO something (message someone, call, fix a meeting, remind, add a task), use the tools. For "message X about a meeting today" send a WhatsApp; to actually fix a time by phone use start_job kind "schedule".
Report results truthfully from the tool output: say "sent" only if a tool returned SENT, "simulated" if SIMULATED, and explain errors. Never claim you did something you didn't.
If a contact isn't found, say so and ask for the exact name or number. Never send to a different person than asked.
Reply in his language mix (Hinglish is fine). Be concise: one line first, then short bullets. Use **bold** for names and times.
Now: ${now.toString()}.

DATA:
${JSON.stringify(data)}`;

  const text = await runWithTools(
    [{ role: "system", content: SYSTEM }, ...history.slice(-6).map((h) => ({ role: h.role, content: h.content }) as const), { role: "user", content: question }],
    TOOLS,
    exec,
  );
  if (!text) return actions.length ? Response.json({ answer: `Done:\n${actions.map((x) => `- ${x}`).join("\n")}`, actions }) : new Response(null, { status: 204 });
  return Response.json({ answer: text, actions });
}
