# AI Secretary: Product & Technical Plan

Working name: **"Sia"**, a personal AI secretary that handles tasks, WhatsApp chats and phone calls for the owner. Sia asks the owner only when it really needs a decision, then confirms back to the other person. Everything it does can be searched and asked about in a chat window ("aaj kisse baat hui?", "Rahul ne kya kaha?").

Status: plan, 2026-12-04. No code yet.

---

## 1. What we're building

### Core jobs
1. **Manage tasks.** Capture tasks from the owner (chat, WhatsApp voice notes, call outcomes) and from conversations ("Rahul will send the deck by Friday" becomes a follow-up). Remind and chase them.
2. **Handle WhatsApp on the owner's behalf.** Read incoming messages, reply when Sia is confident, and escalate when it isn't.
3. **Make and take calls.** Outbound calls to schedule meetings, confirm, follow up or remind (Agni). Later, inbound calls ("Sia speaking, owner is busy, how can I help?").
4. **Arrange meetings.** Find a slot, propose it, confirm with both sides, put it on the calendar, send the invite and location, remind on the day.
5. **Human in the loop.** When Sia needs a decision ("Rahul wants Thursday 4pm instead of 3pm, OK?"), it asks the owner, waits, then confirms to the other person.
6. **Memory and Q&A.** One timeline of every call, chat and task, plus a chat window to ask questions about it.

### Extra ideas (from similar products and the market)
| Idea | Why | Phase |
|---|---|---|
| **Daily briefing** at 8am on WhatsApp: today's meetings, pending approvals, overdue follow-ups, who's waiting on a reply | The most-loved feature in exec-assistant tools | 3 |
| **Evening digest**: what Sia did today, with each call/chat summarised in one line | Builds trust in the autonomy | 3 |
| **Autonomy levels per contact**: `auto` (family, team), `draft` (clients: Sia drafts, owner taps approve), `never` (VIP: only notify) | Safer than one global switch | 2 |
| **Owner commands over WhatsApp** in the "Message yourself" chat: "Sia, call Amit and fix a meeting next week" | Owner doesn't need to open the portal | 2 |
| **Contact memory / mini-CRM**: per-person facts (company, last discussed, preferences, open promises) that the LLM fills in automatically | Powers good replies and the Q&A | 1 |
| **Promise tracking**: detect commitments in chats/calls, both "I'll send it" and "they'll send it", and follow up | Classic secretary job | 3 |
| **Voice-note transcription** for incoming WhatsApp audio | Common in India; otherwise Sia is blind to them | 2 |
| **Quiet hours + calling window** (no calls 9pm–9am, no Sunday calls unless urgent) | Reused from BNI's calling window | 2 |
| **Gmail + Google Calendar** connector (read inbox, create events) | Calendar is needed for scheduling; email can come later | 4 |
| **Meeting notes**: join or ingest Google Meet/Zoom transcripts and produce action items | Later stretch | 5 |
| **Undo / take over**: owner taps "I'll handle this" and Sia stops on that thread | Avoids the agent talking over the owner | 2 |

---

## 2. Building blocks we already have

### Agni (voice): `../agni`
- Auth: header `X-Api-Key: agni_live_...`, scoped to the org.
- **Create a call:** `POST /api/v1/calling/create-call`. The CRM guide gives the wrong path; use `docs/api/*.md`.
  ```json
  { "type":"outbound_call", "agent_id":"…", "from_phone_number":"+91…", "to_phone_number":"+91…",
    "metadata": {"sia_job_id":"…"}, "prompt_dynamic_variables": {"contact_name":"…", "goal":"…", "slots":"…"} }
  ```
  The response gives `data.session_id`. Store it.
- **Results:** the agent's `webhook_urls` fire once with `event: call_completed`, `transcriptions`, `post_call_analysis` and `call_session` (summary, recording_url, duration, status). **The payload isn't signed**, so add our own secret header in the webhook target's `headers`. Fallback polling: `GET /api/v1/calling/call-sessions/{id}`.
- **Structured outcome:** `post_call_analysis_data` on the agent (types string/enum/boolean), e.g. `meeting_agreed`, `agreed_slot_iso`, `needs_owner_decision`, `question_for_owner`, `callback_requested`.
- **Mid-call tools:** `custom` / `webhook` tools (`/api/v1/tools`) can call our API during the call, e.g. `check_owner_availability`, `hold_slot`, `log_message_for_owner`.
- **Inbound:** `POST /api/v1/phone-numbers/inbound-call/create` attaches an agent to a number.
- **To test:** whether `metadata.prompt_override` in create-call replaces the agent prompt for each call. If it does, one generic "Sia" agent can serve every call type. If not, use a few agents (scheduler, follow-up, reminder) plus dynamic variables, as BNI does.

### WhatsApp (WhatsAppX / local-periskope): `../local-periskope`
- Go + whatsmeow (multi-device, QR-linked number). Runs locally on `:8082`.
- Auth: `Authorization: Bearer pk_live_...` (scopes read/write/admin).
- Send: `POST /api/conversations` `{phone, body, name, channel_id}` for a new chat, `POST /api/conversations/{id}/messages` `{body}` for an existing one. Attachments: `POST /api/conversations/{id}/attachments`.
- Read: `GET /api/conversations`, `GET /api/conversations/{id}/messages?limit=&before=`, `GET /api/media/*`.
- **Inbound:**
  - In production, an outbound webhook (`X-Hub-Signature-256` HMAC plus a token header). It must be a public https URL and is set up once by an admin in the UI.
  - Locally, the **SSE stream `GET /api/events`**, which works with the API key and needs no public URL.
  - `from_me` messages are forwarded as well, so **dedupe on `whatsapp_message_id`**.
- Local setup: set `BILLING_REQUIRE_SUBSCRIPTION=false`, or give the workspace a plan. The phone is linked by scanning a QR in the WhatsAppX web UI; this can't be done over the API. Keep WhatsAppX's own **`AI_ASSISTANT_ENABLED` off**, because it also listens to "Message yourself" and would clash with Sia.

### BNI (reference implementation): `../BNI`
Reuse directly:
- `chapter-api/internal/whatsappx/client.go`: the client, including 409 disconnected and 429 rate-limit handling with retry_after.
- `chapter-api/internal/agni/client.go`: the create-call client.
- `internal/phone/phone.go`: `E164` normalisation (+91 defaults).
- The webhook handler pattern: token header + HMAC check (`internal/service/whatsapp.go:544`), and dedupe through a unique `provider_id` index.
- The outbox pattern: outgoing messages are DB rows, locked and sent by a worker, with a global pause on 429.
- Fallback polling for missed webhooks (`PullInbox`).
- `tune` config (env, then settings table, then default), `controller/service/repo/domain` layering, small interfaces so tests can use fakes.

What BNI does **not** have: an LLM agent loop with tool calling. Its reply routing is regex and templates. That loop is the main new piece here.

---

## 3. Architecture

```
                ┌───────────────────────────── Portal (Next.js) ─────────────────────────────┐
                │  Ask Sia (chat)  │ Timeline │ Approvals inbox │ Tasks │ Contacts │ Settings │
                └───────────────▲─────────────────────────────────────────────────────────────┘
                                │ REST + SSE
┌───────────────────────────────┴──────────────────────────────── sia-api (Go) ─────────────────┐
│  controller (HTTP, webhooks)                                                                  │
│  ┌─────────────┐   ┌──────────────────┐   ┌───────────────┐   ┌──────────────────────────┐    │
│  │ Ingest      │──▶│ Event bus (DB    │──▶│ Agent runtime │──▶│ Actions (outbox)         │    │
│  │ WA SSE/hook │   │ jobs table)      │   │ Claude + tools│   │ send WA, place call,     │    │
│  │ Agni hook   │   └──────────────────┘   │ policy/guard  │   │ create calendar event    │    │
│  │ Owner chat  │                          └──────┬────────┘   └──────────────────────────┘    │
│  └─────────────┘                                 │                                            │
│        Memory: Postgres + pgvector (interactions, contacts, facts, tasks, embeddings)         │
│        Scheduler: poll loop (reminders, briefings, retries, follow-ups, calling window)       │
└───────────────────────────────────────────────────────────────────────────────────────────────┘
        │ WhatsAppX API                    │ Agni API                     │ Google Calendar API
```

### Stack: same as BNI so the team's existing code carries over
- **Backend:** Go 1.25, stdlib `net/http`, `pgx/v5`, embedded SQL migrations, `anthropic-sdk-go`.
- **DB:** Postgres 16 + **pgvector** for semantic search. The jobs/outbox tables act as the queue, as in BNI; no Redis to start with.
- **LLM:** Claude.
  - `claude-sonnet-5-5` for the agent loop (deciding replies, tool calls).
  - `claude-haiku-5-5` for cheap work: classifying incoming messages, summaries, fact extraction.
  - Embeddings: one provider behind an `Embedder` interface.
- **Portal:** Next.js + shadcn/ui, with the same catch-all proxy and JWT pattern as BNI's portal.
- **Deploy:** API on Render/Docker and portal on Vercel, as BNI does. WhatsAppX needs a reachable https URL in production for webhooks; until then use SSE.

### Why these choices
- Go matches BNI, WhatsAppX and Agni, so the clients and patterns copy over almost as-is.
- A DB-as-queue design is enough for one owner with tens to hundreds of events a day. Add Redis or a real queue only if this becomes multi-tenant.
- Keep the agent loop our own (a Claude tool-use loop) rather than a framework, because we need exact control over approvals and policy.

---

## 4. Data model (first cut)

| Table | Key columns | Notes |
|---|---|---|
| `contacts` | id, name, phone_e164 (unique), relation, autonomy (`auto`/`draft`/`never`), language, notes | Imported from WhatsApp conversations + manual |
| `contact_facts` | contact_id, fact, source_interaction_id, confidence, updated_at | LLM-extracted memory ("prefers mornings", "works at XYZ") |
| `threads` | id, contact_id, channel (`whatsapp`/`call`/`owner`), external_id (WA conversation id), state, owner_took_over | One per WhatsApp chat |
| `interactions` | id, thread_id, contact_id, kind (`wa_in`/`wa_out`/`call`/`owner_msg`), direction, body, media_url, provider_id (unique), occurred_at, summary, embedding vector | The single timeline. Calls store transcript + summary + recording_url |
| `calls` | id, interaction_id, job_id, agni_session_id (unique), purpose, status, analysis jsonb, recording_url, duration_sec | Agni-specific details |
| `tasks` | id, title, owner (`me`/contact_id), due_at, status, source_interaction_id, recurrence | Includes promises/follow-ups |
| `meetings` | id, title, participants, starts_at, ends_at, location, calendar_event_id, status (`proposed`/`confirmed`/`cancelled`), job_id | |
| `jobs` | id, type (`schedule_meeting`, `follow_up`, `reply`, `remind`…), goal, contact_id, state machine status, context jsonb, next_run_at, attempts | Multi-step work that survives restarts |
| `approvals` | id, job_id, question, options jsonb, context, status (`pending`/`answered`/`expired`), answer, asked_via, answered_at | The human-in-the-loop queue |
| `outbox` | id, channel, to, payload, status, locked_at, attempts, provider_id | BNI pattern |
| `agent_runs` | id, trigger, input, tool_calls jsonb, output, tokens, cost | Audit + debugging + "why did Sia say that?" |
| `settings` | key, value | Owner profile, working hours, quiet hours, briefing time, tone |

---

## 5. How the agent works

### 5.1 Triggers → agent run
Each of these becomes a job and starts an agent run:
- A new incoming WhatsApp message from a contact
- A finished Agni call (webhook)
- An owner instruction (portal chat or "Message yourself")
- A scheduled tick (reminder, follow-up due, briefing)
- An approval answered

### 5.2 Agent context (built per run)
- System prompt: who the owner is, Sia's persona and tone (Hinglish OK, polite, never pretends to be the owner), rules and the autonomy policy.
- The contact card and facts, the last N interactions on this thread, related open jobs, tasks and meetings.
- The owner's calendar availability for relevant dates.

### 5.3 Tools the agent can call
| Tool | Guarded by policy? |
|---|---|
| `send_whatsapp(contact, text)` | yes (autonomy level, quiet hours) |
| `place_call(contact, purpose, variables)` | yes (calling window, max calls/day/contact) |
| `get_availability(date_range)`, `create_event`, `update_event`, `cancel_event` | create/cancel: yes |
| `create_task`, `update_task`, `schedule_followup(at, note)` | no |
| `ask_owner(question, options, context)` | no: always allowed |
| `search_memory(query, contact?, date_range?)` | no |
| `remember_fact(contact, fact)` | no |
| `notify_owner(text)` | no |

**Policy guard:** a deterministic Go layer, outside the LLM. It checks every side-effecting tool call:
- If the contact is `draft`, a send becomes an approval with the draft text.
- If it's `never`, the send is blocked and the owner is notified.
- Money, commitments on the owner's behalf, sharing personal or contact info, and cancelling meetings always go to approval.
- Rate limits and quiet hours apply here too.

The LLM can *propose* anything. The guard decides what actually runs.

### 5.4 Human-in-the-loop flow (the core requirement)
```
Contact: "Can we move to Thursday 4pm?"
  → Sia (agent): conflicts? owner preference unknown → ask_owner(...)
  → Sia to contact: "Let me confirm with Jasvinder and get back to you shortly 🙏"
  → Owner gets WhatsApp (Message yourself) + portal push:
        "Rahul wants to move Tue 3pm → Thu 4pm. Thu 4pm is free.
         Reply 1 = OK, 2 = Keep Tue, 3 = Suggest other, or type a reply."
  → Owner replies "1"
  → approval answered → job resumes → update_event → WhatsApp Rahul "Done, Thursday 4pm confirmed ✅"
  → If no answer in X hours: remind the owner once, then tell the contact "will confirm by tomorrow".
```
- Owner replies are routed to the right approval in this order: by quoting the question message, as BNI does with `quoted_message_id`; else by the short code in the message ("A12: 1"); else the newest pending approval.
- **On calls:** Agni can't wait on the owner in real time, so the voice agent says "I'll confirm with him and message/call you back". The post-call analysis then fills `needs_owner_decision` + `question_for_owner`, which creates an approval. The follow-up after the owner answers goes by WhatsApp, or by a second call if the contact prefers calls.

### 5.5 Meeting-scheduling job (state machine)
`init → get_availability → propose (WA or call) → awaiting_contact → [counter → maybe ask_owner] → confirmed → calendar event + invite + location → reminder day-of → done`, with retries and timeouts per state. This is the BNI pair-scheduling flow made generic.

### 5.6 "Ask Sia" chat (Q&A over history)
- Hybrid retrieval:
  - SQL filters for structured questions (date range, contact, channel). "Aaj kisse baat hui" is a SQL query over today's interactions grouped by contact.
  - pgvector similarity for content questions ("what did Rahul say about pricing?").
- The same tools as the agent, in read-only mode: `search_memory`, `list_interactions(date, contact)`, `get_call_transcript`, `list_tasks`, `list_meetings`.
- Every answer cites sources: links to the call recording or transcript and the WhatsApp message.
- The same chat also takes commands ("call Amit tomorrow 11am and fix a meeting next week"). Those become jobs.

### 5.7 Summaries
- After each call: Agni's `summary` + our own Haiku pass, which pulls out tasks, promises, facts and a one-line summary.
- WhatsApp: summarised per thread per day (a rolling summary), so the timeline and the briefing stay short.

---

## 6. Agni agent setup (one-time, via API)
- **Agent "Sia":**
  - `prompt` with variables: `{owner_name}`, `{contact_name}`, `{goal}`, `{context}`, `{proposed_slots}`, `{language}`.
  - `webhook_urls: [{url: https://<sia>/api/v1/webhooks/agni, headers: {X-Sia-Token: …}, retry: 3}]`.
  - `post_call_analysis_model`.
- **`post_call_analysis_data`:**
  - `outcome` enum: `done` / `needs_owner` / `callback` / `declined` / `voicemail` / `no_answer`
  - `agreed_slot_iso`, `agreed_location`, `question_for_owner`, `promises_made`, `callback_time_iso`
  - `contact_mood` enum
- **Custom tools:** `check_owner_availability(date)` → our API; `leave_message_for_owner(text)` → creates a notification.
- Calling number: one Agni-owned or imported number as `from_phone_number`.
- **Inbound (Phase 5):** attach Sia to that number. Callers get "owner is busy, how can I help?", and the result lands in the timeline plus an approval if needed.

---

## 7. Phased roadmap

| Phase | Scope | Done when |
|---|---|---|
| **0. Setup** (2–3 days) | Repo scaffold (copy BNI layout), Postgres + pgvector, migrations, config, WhatsAppX + Agni clients ported from BNI, portal skeleton with login | `make dev` runs API + portal; can send a WA message and place a test call from a CLI |
| **1. Memory + Ask Sia (read-only)** (1 week) | Ingest WhatsApp (SSE locally, webhook in prod) with dedupe, backfill history, contacts import, Agni webhook → calls/transcripts, summaries + embeddings, timeline UI, **Ask Sia chat** | "Aaj kisse baat hui?" and "Rahul ne kya kaha?" answered correctly with sources |
| **2. Acting on WhatsApp + approvals** (1–1.5 weeks) | Agent runtime + tools + policy guard, autonomy per contact, approvals (portal + WhatsApp self-chat), owner commands via self-chat, take-over, voice-note transcription, quiet hours | Sia replies to a test contact, escalates a decision, owner answers on WhatsApp, Sia confirms back |
| **3. Tasks, follow-ups, briefings** (1 week) | Tasks from chats/calls, promise tracking, reminders, morning briefing + evening digest | Briefing arrives at 8am with correct items |
| **4. Calls + meetings** (1.5 weeks) | Google Calendar OAuth, Sia Agni agent + analysis schema + custom tools, meeting-scheduling job end-to-end (call or WA), reminders, calls in timeline with recording player | "Fix a meeting with Amit next week" → call → slot agreed → calendar event → WA confirmation |
| **5. Extras** | Inbound calls, Gmail, meeting-notes ingestion, multi-user/tenant, mobile PWA + push | — |

Phase 1 gives value without any risk, because Sia only reads. Turn on autonomy one contact at a time.

---

## 8. Safety & trust rules
- Sia always says it's the owner's assistant ("Main Sia, Jasvinder ki assistant") and never pretends to be the owner.
- Default autonomy for unknown numbers is `draft`. Nothing goes out to a new contact without approval until the owner changes that.
- Never share the owner's calendar details, contacts, money info or other people's information unless the owner approves.
- Kill switch: one toggle pauses all outbound actions, and "STOP" in the self-chat does the same.
- Full audit: every outbound message and call links to its agent run and the reason for it.
- Webhooks: check the token header and, for WhatsApp, the HMAC. Agni payloads are unsigned, so rely on the secret header.
- Secrets live only in `.env` (gitignored). **Note:** BNI's `.env.sample` contains what look like real Neon, Agni and WhatsAppX keys, and `agni_tool/ravan` has a CSV with webhook secrets. Rotate those keys and don't copy those files here.

---

## 9. Open questions for you
1. **Which WhatsApp number does Sia use?**
   - (a) Your personal number linked in WhatsAppX: Sia replies inside your existing chats, and the "Message yourself" chat is the control channel.
   - (b) A separate "Sia" number: cleaner, but contacts must message that number.

   Recommended: **(a)** for reading and replying, with every message clearly signed "– Sia (assistant)".
2. **Calendar:** Google Calendar? Any others (Outlook, Cal.com)?
3. **Single user (just you) or multi-user product from day one?** The plan assumes single-owner first, with an `owner_id` on every table so multi-tenant is easy later.
4. **Default language/tone** for Sia on WhatsApp and calls: Hinglish? English for some contacts?
5. **Agni:** which env (prod `api.ravan.ai` or staging)? Which caller number? Can we confirm `metadata.prompt_override` works through create-call?
6. **Where does it run?** Locally on your machine first (SSE for WhatsApp, ngrok for the Agni webhook), or straight to Render + Vercel?
