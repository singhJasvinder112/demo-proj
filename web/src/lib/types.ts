export type Autonomy = "auto" | "draft" | "never";

export type Relation = "client" | "team" | "vendor" | "investor" | "family" | "network" | "advisor" | "prospect";

export interface Contact {
  id: string;
  name: string;
  phone: string;
  company: string;
  role: string;
  relation: Relation;
  autonomy: Autonomy;
  language: "Hinglish" | "English" | "Hindi";
  hue: number; // avatar colour
  facts: string[];
  prefersCalls?: boolean;
  demo?: boolean; // seeded demo contact: never called/messaged on its own number
}

export type Sender = "contact" | "sia" | "owner";

export interface Message {
  id: string;
  threadId: string;
  from: Sender;
  text: string;
  at: string; // ISO
  note?: string; // small annotation e.g. "Sent after your approval"
  delivery?: "sent" | "failed"; // real WhatsApp delivery (absent = simulated)
}

export interface Thread {
  id: string;
  contactId: string;
  summary: string;
  ownerTookOver: boolean;
  unread: number;
  typing?: boolean;
}

export interface TranscriptLine {
  speaker: "sia" | "contact";
  text: string;
}

export type CallStatus = "queued" | "ringing" | "in_progress" | "completed" | "no_answer";

export interface Call {
  id: string;
  contactId: string;
  direction: "outbound" | "inbound";
  purpose: string;
  status: CallStatus;
  startedAt: string;
  durationSec: number;
  summary: string;
  transcript: TranscriptLine[];
  analysis: { label: string; value: string }[];
  outcome: string;
  sentiment: "positive" | "neutral" | "negative";
  live?: boolean; // placed through Agni
  toNumber?: string;
  redirected?: boolean; // test mode: rang SIA_TEST_PHONE instead of the contact
  sessionId?: string;
  recordingUrl?: string;
  error?: string;
  actionsApplied?: boolean; // outcome (meeting/approval/tasks) already acted on
}

export type Effect =
  | { type: "meeting_update"; meetingId: string; start: string; end: string; location?: string; status?: Meeting["status"] }
  | { type: "meeting_cancel"; meetingId: string }
  | { type: "task_create"; title: string; contactId?: string; due?: string }
  | { type: "meeting_create"; meeting: Omit<Meeting, "id"> };

export interface ApprovalOption {
  id: string;
  label: string;
  primary?: boolean;
  reply?: string; // what Sia sends to the contact
  effects?: Effect[];
}

export interface Approval {
  id: string;
  contactId: string;
  title: string;
  question: string;
  context: string;
  draft?: string;
  source: "whatsapp" | "call" | "email";
  options: ApprovalOption[];
  status: "pending" | "answered";
  answer?: string;
  createdAt: string;
  answeredAt?: string;
}

export type TaskStatus = "todo" | "doing" | "done";

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  due?: string;
  contactId?: string;
  source: "call" | "whatsapp" | "owner" | "sia";
  priority: "high" | "med" | "low";
  assignee: "me" | "sia" | "them";
}

export interface Meeting {
  id: string;
  title: string;
  contactIds: string[];
  start: string;
  end: string;
  location: string;
  mode: "in_person" | "video" | "phone";
  status: "confirmed" | "proposed" | "cancelled";
  arrangedBy: "sia" | "owner";
  notes?: string;
}

export type ActivityKind = "whatsapp" | "call" | "approval" | "task" | "meeting" | "system";

export interface Activity {
  id: string;
  at: string;
  kind: ActivityKind;
  text: string;
  contactId?: string;
  href?: string;
}

export interface JobStep {
  label: string;
  status: "done" | "active" | "pending";
}

export interface Job {
  id: string;
  title: string;
  contactId: string;
  status: "running" | "waiting_owner" | "done";
  steps: JobStep[];
  callId?: string;
  createdAt: string;
}

export interface Toast {
  id: string;
  title: string;
  body?: string;
  tone: "brand" | "success" | "info";
}

export interface Settings {
  siaActive: boolean;
  quietStart: string;
  quietEnd: string;
  briefingTime: string;
  digestTime: string;
  maxCallsPerDay: number;
  defaultAutonomy: Autonomy;
  signature: string;
  live: boolean; // use real Agni calls + WhatsAppX messages when configured
  availability: Availability;
}

/** When Sia may offer meetings on the owner's behalf. */
export interface Availability {
  days: number[]; // 0 = Sunday … 6 = Saturday
  windows: { start: string; end: string }[]; // "HH:MM" in local time, same for every working day
  meetingMins: number;
  bufferMins: number; // gap kept free around existing meetings
  minNoticeHours: number; // earliest offer is this far from now
}

export interface Integrations {
  agni: { ready: boolean; reason?: string; from?: string | null; agentId?: string; web?: boolean };
  whatsapp: { ready: boolean; reason?: string; connected: boolean; error?: string };
  testPhone: { set: boolean; e164: string | null };
  llm: boolean;
  llmModel?: string;
}

export interface AskTurn {
  id: string;
  role: "user" | "sia";
  text: string;
  at?: string;
  via?: "claude" | "local";
  voice?: boolean;
  chip?: boolean;
}

export interface AskChat {
  id: string;
  title: string;
  updatedAt: string;
  turns: AskTurn[];
}
