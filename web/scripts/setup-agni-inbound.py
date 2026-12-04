#!/usr/bin/env python3
"""
Sets up inbound calls for Sia in ONE organization only (DemoAMM):
  1. creates a separate agent "Sia — Inbound" (its prompt holds your free slots;
     the app keeps that prompt up to date, and only that agent's),
  2. creates an end_call tool for it and attaches it (PATCH on the new agent only),
  3. routes inbound calls on +911140566618 to it (POST inbound-call/create).

Safety: aborts unless the key belongs to DemoAMM and the number has NO inbound
rule yet (so nothing existing is replaced). Never touches other agents/numbers.
Created ids are appended to scripts/agni-created.json.

Usage:  python3 scripts/setup-agni-inbound.py           (dry run)
        python3 scripts/setup-agni-inbound.py --apply
"""
import json, os, sys, urllib.request, urllib.error

EXPECTED_ORG_ID = "0d23206b-d258-4c69-acc9-b6554770750b"  # DemoAMM
NUMBER = "+911140566618"
AGENT_NAME = "Sia — Inbound"
HERE = os.path.dirname(os.path.abspath(__file__))
ENV = os.path.join(HERE, "..", ".env.local")
CREATED = os.path.join(HERE, "agni-created.json")

env = {}
for line in open(ENV):
    line = line.strip()
    if line and not line.startswith("#") and "=" in line:
        k, v = line.split("=", 1)
        env[k] = v
BASE, KEY = env.get("AGNI_BASE_URL", "").rstrip("/"), env.get("AGNI_API_KEY", "")
if not BASE or not KEY:
    sys.exit("AGNI_BASE_URL / AGNI_API_KEY missing")


def call(method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method, headers={"X-Api-Key": KEY, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, data=json.dumps(body).encode() if body is not None else None, timeout=30) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


# Placeholder prompt: the Sia app replaces it with your live free slots on start.
PROMPT = """You are Sia, the personal AI secretary of Jasvinder Singh (founder, Ravan AI). You answer calls to his line.
Book meetings only in slots the Sia app gives you. No slots are loaded yet: take the caller's name, purpose and preferred time, and say Jasvinder ji's team will confirm on WhatsApp."""

POST_CALL = [
    {"name": "outcome", "type": "enum", "choices": ["booked", "needs_owner", "message", "callback", "info_only", "spam"],
     "description": "booked = caller agreed to one of the offered slots; needs_owner = caller wants a time not offered, or something only the owner can decide; message = caller left a message for the owner; callback = caller asked the owner to call back; info_only = general question answered; spam = sales/spam/wrong number."},
    {"name": "caller_name", "type": "string", "description": "The caller's name as they said it. Empty string if not given."},
    {"name": "caller_company", "type": "string", "description": "Caller's company or organisation. Empty string if not given."},
    {"name": "purpose", "type": "string", "description": "Why they called, in a few words."},
    {"name": "agreed_slot", "type": "string", "description": "The offered slot the caller agreed to, as YYYY-MM-DD HH:MM in Asia/Kolkata. Empty string if none."},
    {"name": "requested_slot", "type": "string", "description": "A different day/time the caller asked for instead, as YYYY-MM-DD HH:MM Asia/Kolkata. Empty string if none."},
    {"name": "location", "type": "string", "description": "Meeting place or mode (office, phone, Google Meet) if discussed. Empty string if none."},
    {"name": "message_for_owner", "type": "string", "description": "The message or question the caller wants passed to the owner, in one or two sentences. Empty string if none."},
    {"name": "callback_time", "type": "string", "description": "When the caller wants a call back, as YYYY-MM-DD HH:MM Asia/Kolkata. Empty string if not asked."},
    {"name": "summary_line", "type": "string", "description": "One sentence summary of the call in English."},
]


def main(apply):
    st, agents = call("GET", "/api/v1/agents?limit=100")
    if st != 200:
        sys.exit(f"cannot list agents ({st})")
    orgs = {a.get("organizationId") for a in agents.get("data", [])}
    st, nums = call("GET", "/api/v1/phone-numbers/list")
    numbers = {n.get("number") for n in (nums.get("data") or [])}
    st, rules = call("GET", "/api/v1/phone-numbers/inbound-calls")
    rules = rules.get("data") or []
    print("orgs:", orgs, "| numbers:", numbers, "| inbound rules:", rules)
    if orgs != {EXPECTED_ORG_ID} or NUMBER not in numbers:
        sys.exit("ABORT: key is not the DemoAMM org. Nothing changed.")
    if any(r.get("phone_number") == NUMBER or r.get("phoneNumber") == NUMBER for r in rules):
        sys.exit(f"ABORT: {NUMBER} already has an inbound rule. Nothing changed.")
    existing = [a for a in agents["data"] if a.get("agentName") == AGENT_NAME]

    agent_body = {
        "agent_name": AGENT_NAME, "model": "Agni 5.0", "s2s_model": "Agni 5.0", "voice_id": "Riya Hinglish",
        "temperature": 0.5, "prompt": PROMPT,
        "begin_message": "Namaste! Main Sia, Jasvinder Singh ji ki assistant. Bataiye, main aapki kya madad kar sakti hoon?",
        "start_speaker": "agent", "max_call_duration_ms": 360000, "ring_duration_ms": 30000,
        "endcall_on_silence_duration": 12000, "interruption_sensitivity": 0.3,
        "post_call_analysis_model": "gpt-4o-mini", "post_call_analysis_data": POST_CALL,
        "agent_type": "single_prompt", "memory": True, "calendar_timezone": "Asia/Kolkata", "webhook_urls": [],
    }
    if not apply:
        print("DRY RUN. Would create agent", AGENT_NAME if not existing else f"(exists: {existing[0]['id']})",
              "+ end_call tool, and POST inbound-call/create for", NUMBER)
        return

    created = json.load(open(CREATED)) if os.path.exists(CREATED) else {}
    if existing:
        agent_id = existing[0]["id"]
        print("agent exists:", agent_id)
    else:
        st, ag = call("POST", "/api/v1/agents", agent_body)
        if st not in (200, 201):
            sys.exit(f"agent create failed ({st}): {ag}")
        a = ag.get("data", ag)
        a = a.get("agent", a)
        agent_id = a["id"]
        created["inbound_agent_id"] = agent_id
        json.dump(created, open(CREATED, "w"), indent=1)
        print("created agent", agent_id)

        st, tool = call("POST", "/api/v1/tools", {"name": "end_call", "description": "End the call politely once the conversation is finished.", "type": "end_call", "definition": {}, "agent_id": agent_id})
        if st not in (200, 201):
            sys.exit(f"tool create failed ({st}): {tool}")
        t = tool.get("data", tool)
        t = t.get("tool", t)
        created["inbound_tool_id"] = t["id"]
        json.dump(created, open(CREATED, "w"), indent=1)
        st, res = call("PATCH", f"/api/v1/agents/{agent_id}", {"selected_tools": [t["id"]]})
        if st not in (200, 201):
            sys.exit(f"attach tool failed ({st}): {res}")
        print("created + attached tool", t["id"])

    st, rr = call("POST", "/api/v1/phone-numbers/inbound-call/create",
                  {"phone_number": NUMBER, "agent_id": agent_id, "agent_name": AGENT_NAME, "timezone": "Asia/Kolkata", "max_concurrent": 2})
    if st not in (200, 201, 202):  # 202 = accepted, provisioning
        sys.exit(f"inbound rule create failed ({st}): {rr}")
    d = rr.get("data") or {}
    created["inbound_dispatch_rule_id"] = d.get("inbound_id") or d.get("dispatch_rule_id") or d.get("dispatchRuleId")
    json.dump(created, open(CREATED, "w"), indent=1)
    print("inbound rule:", rr)

    st, chk = call("GET", f"/api/v1/agents/{agent_id}")
    c = chk.get("data", chk)
    c = c.get("agent", c)
    print("verify: org", c.get("organizationId"), "| name", c.get("agentName"), "| tools", c.get("selectedTools"))
    st, rules = call("GET", "/api/v1/phone-numbers/inbound-calls")
    print("inbound rules now:", rules.get("data"))


if __name__ == "__main__":
    main("--apply" in sys.argv)
