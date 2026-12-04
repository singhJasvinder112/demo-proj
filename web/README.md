# Sia — AI Secretary (demo)

The AI secretary described in [`../PLAN.md`](../PLAN.md). Sia runs on the server: state is saved in `data/sia.json`, jobs keep running if you close the tab, and every open tab updates live. It starts with demo data. Real Agni calls and WhatsAppX messages switch on as soon as their keys are in `.env.local`; anything not configured runs as a simulation.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
```

Optional: put `OPENAI_API_KEY` in `.env.local` and "Ask Sia" answers with OpenAI, grounded in your data. Without a key, a built-in local engine answers. It understands Hinglish questions too.

## What to try

| Where | Try this |
|---|---|
| **Today** (`/`) | Approve Rahul's reschedule. Sia confirms back on WhatsApp and moves the meeting. |
| **Ask Sia** (`/ask`) | "Aaj kisse baat hui?", "Rahul ne kya kaha?", "Pending approvals?", or a job: "Karan ko call karke meeting fix karo". |
| **Give Sia a job** | Pick a contact and choose *Fix a meeting*. Watch the call happen live: a floating pill and the transcript on `/calls`. A counter-offer becomes an approval for **Draft** contacts and is auto-booked for **Auto** contacts. |
| **Inbox** (`/inbox`) | Click **Simulate incoming message**. It cycles through five scenarios:<br>• Priya (auto): Sia replies and blocks your calendar.<br>• Karan (draft): Sia writes a draft and waits for your approval.<br>• Neha (VIP): Sia notifies you only.<br>• Sanjay (auto): Sia updates a task.<br>• Mom (family): Sia adds a reminder.<br>You can also take over a chat, or change autonomy per person. |
| **Approvals** | Answer with a button, or "Reply in my words" and Sia relays your text. |
| **Tasks / Meetings / Contacts / Settings** | Add or complete tasks, use the week calendar, read contact memory, pause Sia with the kill switch, reset the demo. |
| **Features** (`/features`) | Product tour with diagrams. |

Use **Reset** (sidebar, bottom-left) to restore the starting data.

## Going live

Fill in `.env.local` (template: `.env.example`) and restart the server. **Settings → Live mode** shows what is live, and why when something isn't.

| Key | What it switches on |
|---|---|
| `AGNI_API_KEY`, `AGNI_AGENT_ID`, `AGNI_CALLER_E164` | Real calls from Sia's agent (DemoAMM org). The app reads transcript, recording and post-call analysis back, then books the meeting, asks you, or adds tasks. |
| `WHATSAPPX_API_KEY` (scope "write") | Real WhatsApp sends, plus live inbound messages over WhatsAppX's event stream. |
| `SIA_TEST_PHONE` | Safety. While set, every real call and message goes **only** to this number, whichever contact you pick. If the value isn't a valid phone, nothing real goes out. |
| `OPENAI_API_KEY` (optional `OPENAI_MODEL`, default gpt-4o-mini) | OpenAI writes WhatsApp replies and answers in Ask Sia. Without it, Sia uses templates and the local Q&A engine. |

Seeded demo contacts are never dialled on their own (fake) numbers. Add real people under **Contacts → Add contact**.

## Code map

- `src/lib/demo-data.ts`: contacts, chats, calls, meetings, approvals and tasks. Times are relative to now.
- `src/server/engine.ts`: Sia's brain on the server. It holds every action, real and simulated calls, inbound WhatsApp handling and autonomy rules.
- `src/server/agni.ts`, `src/server/whatsappx.ts`, `src/server/config.ts`: the integrations and the test-phone safety guard.
- `src/app/api/{state,stream,action}`: snapshot, live updates (SSE) and actions.
- `src/lib/store.ts`: the browser's live mirror of the server state.
- `src/lib/ask-engine.ts`: the local Q&A and command parser for Ask Sia.
- `src/app/api/ask/route.ts` + `src/server/llm.ts`: the optional OpenAI mode.
- `src/app/(app)/*`: the app screens. Each `page.tsx` is a thin wrapper and the screen itself is in `View.tsx`.
- `src/app/features`: the features page. Its diagrams are in `src/components/features/Diagrams.tsx`.
