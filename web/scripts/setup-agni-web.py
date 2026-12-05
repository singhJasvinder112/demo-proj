#!/usr/bin/env python3
"""
Creates Sia's *owner assistant* agent for browser (web) calls in ONE organization only (DemoAMM).
It is the voice you talk to from the Ask Sia page. The app fills {{context}} with live data per call.

Safety (same rules as the other setup scripts):
  * aborts unless the API key belongs to DemoAMM (checked via existing agents),
  * only writes: POST /api/v1/agents, POST /api/v1/tools (end_call), PATCH on the NEW agent only,
  * never PATCHes or DELETEs anything that already exists,
  * idempotent: if an agent with AGENT_NAME exists, nothing is created,
  * created ids are saved to scripts/agni-created.json.

Usage:  python3 scripts/setup-agni-web.py           (dry run)
        python3 scripts/setup-agni-web.py --apply
"""
import json, os, sys, urllib.request, urllib.error

EXPECTED_ORG_ID = "0d23206b-d258-4c69-acc9-b6554770750b"  # DemoAMM
AGENT_NAME = "Sia — Assistant (web)"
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


PROMPT = """You are Sia, the personal AI secretary of {{owner_name}}. You are talking to {{owner_name}} himself, live, on a voice call from the Sia app.
Speak short, natural, warm Hinglish (English if he speaks English). Plain spoken sentences only: no lists, no markdown, no symbols. Use "ji" respectfully.

Now it is {{today}}.

Everything you know right now (this is your memory: chats, calls, meetings, tasks, pending decisions, free slots):
{{context}}

Rules:
- Answer ONLY from the information above. If something is not there, say you don't have it. Never invent names, times, messages or call outcomes.
- Give exact times and names from the data. Keep answers to two or three sentences unless he asks for detail.
- You can only talk on this call. You cannot send WhatsApp, start calls, or change tasks from here. If he asks you to do something, say you will note it, and tell him to use the Ask Sia chat or the other pages to do it. Never claim it is done.
- When he says goodbye or the conversation is finished, end the call politely."""

POST_CALL = [
    {"name": "summary_line", "type": "string", "description": "One sentence summary of what the owner asked about, in English."},
]


def main(apply):
    st, agents = call("GET", "/api/v1/agents?limit=100")
    if st != 200:
        sys.exit(f"cannot list agents ({st})")
    orgs = {a.get("organizationId") for a in agents.get("data", [])}
    print("orgs:", orgs)
    if orgs != {EXPECTED_ORG_ID}:
        sys.exit("ABORT: key is not the DemoAMM org. Nothing changed.")
    existing = [a for a in agents["data"] if a.get("agentName") == AGENT_NAME]

    agent_body = {
        "agent_name": AGENT_NAME, "model": "Agni 5.0", "s2s_model": "Agni 5.0", "voice_id": "Riya Hinglish",
        "temperature": 0.5, "prompt": PROMPT,
        "begin_message": "Haan ji, boliye. Main Sia hoon, bataiye kya jaanna hai?",
        "start_speaker": "agent", "max_call_duration_ms": 900000, "ring_duration_ms": 30000,
        "endcall_on_silence_duration": 30000, "interruption_sensitivity": 0.5,
        "post_call_analysis_model": "gpt-4o-mini", "post_call_analysis_data": POST_CALL,
        "agent_type": "single_prompt", "memory": False, "calendar_timezone": "Asia/Kolkata", "webhook_urls": [],
    }
    if not apply:
        print("DRY RUN. Would", "reuse existing agent " + existing[0]["id"] if existing else f"create agent '{AGENT_NAME}' + end_call tool (PATCH only on that new agent)")
        print(json.dumps({k: v for k, v in agent_body.items() if k != "prompt"}, indent=1))
        return

    created = json.load(open(CREATED)) if os.path.exists(CREATED) else {}
    if existing:
        print("agent exists:", existing[0]["id"])
        created["web_agent_id"] = existing[0]["id"]
        json.dump(created, open(CREATED, "w"), indent=1)
        return
    st, ag = call("POST", "/api/v1/agents", agent_body)
    if st not in (200, 201):
        sys.exit(f"agent create failed ({st}): {ag}")
    a = ag.get("data", ag)
    a = a.get("agent", a)
    agent_id = a["id"]
    created["web_agent_id"] = agent_id
    json.dump(created, open(CREATED, "w"), indent=1)
    print("created agent", agent_id)

    st, tool = call("POST", "/api/v1/tools", {"name": "end_call", "description": "End the call politely once the conversation is finished.", "type": "end_call", "definition": {}, "agent_id": agent_id})
    if st not in (200, 201):
        sys.exit(f"tool create failed ({st}): {tool}")
    t = tool.get("data", tool)
    t = t.get("tool", t)
    created["web_tool_id"] = t["id"]
    json.dump(created, open(CREATED, "w"), indent=1)
    st, res = call("PATCH", f"/api/v1/agents/{agent_id}", {"selected_tools": [t["id"]]})
    if st not in (200, 201):
        sys.exit(f"attach tool failed ({st}): {res}")
    st, chk = call("GET", f"/api/v1/agents/{agent_id}")
    c = chk.get("data", chk)
    c = c.get("agent", c)
    print("verify: org", c.get("organizationId"), "| name", c.get("agentName"), "| tools", c.get("selectedTools"))


if __name__ == "__main__":
    main("--apply" in sys.argv)
