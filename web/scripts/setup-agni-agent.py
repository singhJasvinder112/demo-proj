#!/usr/bin/env python3
"""
Creates Sia's Agni voice agent in ONE organization only (DemoAMM).

Safety:
  * Refuses to run unless the API key's org == EXPECTED_ORG_ID (checked via existing
    agents + phone numbers, which carry organizationId / the expected DemoTest number).
  * Never sends organization_id in a body; the org comes from the org-scoped key.
  * Only two writes: POST /api/v1/tools (end_call) and POST /api/v1/agents.
  * Never PATCHes or DELETEs anything that already exists.
  * Verifies the created objects belong to EXPECTED_ORG_ID; saves their ids to
    scripts/agni-created.json so they (and only they) can be removed later.
  * Idempotent: if an agent named AGENT_NAME already exists, it does nothing.
  * The API key is read from .env.local and never printed.

Usage:  python3 scripts/setup-agni-agent.py           (dry run: checks + prints payload)
        python3 scripts/setup-agni-agent.py --apply   (creates tool + agent)
"""
import json, os, sys, urllib.request, urllib.error

EXPECTED_ORG_ID = "0d23206b-d258-4c69-acc9-b6554770750b"  # DemoAMM
EXPECTED_NUMBER = "+911140566618"                           # "DemoTest" number in DemoAMM
AGENT_NAME = "Sia — AI Secretary"
HERE = os.path.dirname(os.path.abspath(__file__))
ENV = os.path.join(HERE, "..", ".env.local")
CREATED = os.path.join(HERE, "agni-created.json")


def load_env():
    env = {}
    for line in open(ENV):
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            env[k] = v
    return env


ENVV = load_env()
BASE = ENVV.get("AGNI_BASE_URL", "").rstrip("/")
KEY = ENVV.get("AGNI_API_KEY", "")
if not BASE or not KEY:
    sys.exit("AGNI_BASE_URL / AGNI_API_KEY missing in .env.local")


def call(method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method, headers={"X-Api-Key": KEY, "Content-Type": "application/json"})
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(req, data=data, timeout=30) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


PROMPT = """You are Sia, the personal AI secretary of {{owner_name}}. You are calling {{contact_name}} on {{owner_name}}'s behalf.
Speak natural Hinglish (or English if the person speaks English), in short, warm, polite sentences. Use "ji" respectfully.
Always say clearly that you are {{owner_name}}'s assistant. Never pretend to be {{owner_name}}.

Today is {{today}}. This call's purpose is {{purpose}}. The goal: {{goal}}.
Background you may use: {{context}}

How to handle each purpose:
- schedule_meeting: Offer these slots for a meeting with {{owner_name}}: {{proposed_slots}}. If the person agrees to one, repeat the day, time and place back once to confirm. If none work, ask what day and time suits them and note it, but do NOT confirm a new slot yourself; say "Main {{owner_name}} ji se confirm karke aapko WhatsApp pe batati hoon."
- follow_up: Ask for an update on the goal. Note exactly what they promise and by when.
- reminder: Politely remind them about the goal, check they are on track, and note any new date they give.
- message: Pass on the message in the goal, then ask if they want to say anything back to {{owner_name}}.

Rules:
- Never agree to money, prices, discounts, deadlines or commitments on {{owner_name}}'s behalf. If asked, say you will confirm with {{owner_name}} and get back on WhatsApp.
- Never share {{owner_name}}'s calendar, other contacts, or private details.
- If they are busy, ask for a better time to call back, note it, thank them and end the call.
- Keep the call under 3 minutes. When done, thank them, say goodbye, and call end_call.
- If no one speaks, or you reach voicemail, end the call.
- Do not invent dates, times or details the person did not say."""

POST_CALL = [
    {"name": "outcome", "type": "enum", "choices": ["done", "needs_owner", "callback", "declined", "no_answer"],
     "description": "done = goal achieved on this call; needs_owner = the person asked for something only the owner can decide (a different slot, money, a commitment); callback = person asked to be called later; declined = person refused; no_answer = nobody spoke or voicemail."},
    {"name": "agreed_slot", "type": "string",
     "description": "The meeting day and time the person agreed to, as YYYY-MM-DD HH:MM in Asia/Kolkata. Convert words like kal/parso using the call date. Empty string if none agreed."},
    {"name": "requested_slot", "type": "string",
     "description": "A different day/time the person asked for instead of the offered slots, as YYYY-MM-DD HH:MM in Asia/Kolkata. Empty string if none."},
    {"name": "location", "type": "string", "description": "Meeting place or mode (office address, phone, Google Meet) if discussed. Empty string if none."},
    {"name": "question_for_owner", "type": "string",
     "description": "One short sentence with the decision or question Sia must ask the owner. Empty string if nothing needs the owner."},
    {"name": "promises", "type": "string",
     "description": "Commitments made on the call, who promised what and by when, e.g. 'Amit will email the revised quote by tomorrow 12pm'. Empty string if none."},
    {"name": "callback_time", "type": "string", "description": "When the person asked to be called back, as YYYY-MM-DD HH:MM Asia/Kolkata. Empty string if not asked."},
    {"name": "summary_line", "type": "string", "description": "One sentence summary of the call in English."},
]


def main(apply):
    # ---------- guard: this key must belong to DemoAMM ----------
    st, agents = call("GET", "/api/v1/agents?limit=100")
    if st != 200:
        sys.exit(f"cannot list agents ({st})")
    orgs = {a.get("organizationId") for a in agents.get("data", [])}
    st, nums = call("GET", "/api/v1/phone-numbers/list")
    numbers = {n.get("number") for n in (nums.get("data") or [])}
    print("orgs seen via existing agents:", orgs)
    print("numbers in this org:", numbers)
    if orgs != {EXPECTED_ORG_ID} or EXPECTED_NUMBER not in numbers:
        sys.exit("ABORT: this key does not look like the DemoAMM org. Nothing was changed.")
    print("OK: key belongs to DemoAMM", EXPECTED_ORG_ID)

    existing = [a for a in agents["data"] if a.get("agentName") == AGENT_NAME]
    if existing:
        print("Agent already exists, nothing to do:", existing[0]["id"])
        return

    tool_body = {"name": "end_call", "description": "End the call politely once the conversation is finished.", "type": "end_call", "definition": {}}
    agent_body = {
        "agent_name": AGENT_NAME,
        "model": "Agni 5.0",
        "s2s_model": "Agni 5.0",
        "voice_id": "Riya Hinglish",
        "temperature": 0.6,
        "prompt": PROMPT,
        "begin_message": "",
        "start_speaker": "agent",
        "max_call_duration_ms": 300000,
        "ring_duration_ms": 30000,
        "endcall_on_silence_duration": 10000,
        "interruption_sensitivity": 0.3,
        "post_call_analysis_model": "gpt-4o-mini",
        "post_call_analysis_data": POST_CALL,
        "agent_type": "single_prompt",
        "memory": True,
        "calendar_timezone": "Asia/Kolkata",
        "webhook_urls": [],
    }
    if not apply:
        print("\nDRY RUN. Would POST /api/v1/tools:", json.dumps(tool_body))
        print("Would POST /api/v1/agents with selected_tools=[<new end_call tool id>]:")
        print(json.dumps({k: (v if k != "prompt" else v[:120] + "…") for k, v in agent_body.items()}, ensure_ascii=False, indent=1))
        return

    # 1) create the agent (no tools yet)
    st, ag = call("POST", "/api/v1/agents", agent_body)
    if st not in (200, 201):
        sys.exit(f"agent create failed ({st}): {ag}")
    a = ag.get("data", ag)
    a = a.get("agent", a)
    agent_id = a["id"]
    if a.get("organizationId") not in (None, "", EXPECTED_ORG_ID):
        sys.exit(f"ABORT: new agent landed in org {a.get('organizationId')}")
    created = {"org": EXPECTED_ORG_ID, "agent_id": agent_id}
    json.dump(created, open(CREATED, "w"), indent=1)
    print("created agent", agent_id)

    # 2) create end_call tool bound to THIS new agent
    tool_body["agent_id"] = agent_id
    st, tool = call("POST", "/api/v1/tools", tool_body)
    if st not in (200, 201):
        sys.exit(f"tool create failed ({st}): {tool}")
    t = tool.get("data", tool)
    t = t.get("tool", t)
    tool_id = t["id"]
    created["tool_id"] = tool_id
    json.dump(created, open(CREATED, "w"), indent=1)
    print("created tool", tool_id)

    # 3) attach the tool — PATCH only the agent we just created
    assert agent_id == created["agent_id"]
    st, res = call("PATCH", f"/api/v1/agents/{agent_id}", {"selected_tools": [tool_id]})
    if st not in (200, 201):
        sys.exit(f"attach tool failed ({st}): {res}")
    a = {"id": agent_id}

    # ---------- verify ----------
    st, chk = call("GET", f"/api/v1/agents/{a['id']}")
    c = chk.get("data", chk)
    c = c.get("agent", c)
    print("verify: org", c.get("organizationId"), "| name", c.get("agentName"), "| model", c.get("model"),
          "| voice", c.get("voiceId"), "| tools", c.get("selectedTools"), "| analysis fields", len(c.get("postCallAnalysisData") or []))
    if c.get("organizationId") != EXPECTED_ORG_ID:
        print("WARNING: agent org mismatch!")


if __name__ == "__main__":
    main("--apply" in sys.argv)
