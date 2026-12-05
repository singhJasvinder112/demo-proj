import type { Activity, Approval, Call, Contact, Job, Meeting, Message, Task, Thread, Settings } from "./types";
import { at, minutesAgo } from "./utils";

export const contacts: Contact[] = [
  {
    id: "c_rahul",
    name: "Rahul Mehta",
    phone: "+91 98110 42231",
    company: "Mehta Steels",
    role: "Director",
    relation: "client",
    autonomy: "draft",
    language: "Hinglish",
    hue: 24,
    facts: [
      "Decision maker for the 40-seat voice-bot pilot",
      "Prefers meetings after 3pm",
      "Usually replies on WhatsApp within an hour",
      "Asked for the pilot pricing deck",
    ],
  },
  {
    id: "c_amit",
    name: "Amit Verma",
    phone: "+91 98731 55012",
    company: "Verma Logistics",
    role: "Founder",
    relation: "vendor",
    autonomy: "auto",
    language: "Hinglish",
    hue: 200,
    prefersCalls: true,
    facts: ["Prefers calls over WhatsApp", "Office in Okhla Phase 2", "Sent revised fleet quote (₹4.2L / quarter)"],
  },
  {
    id: "c_priya",
    name: "Priya Sharma",
    phone: "+91 99580 11873",
    company: "Ravan AI",
    role: "Head of Sales",
    relation: "team",
    autonomy: "auto",
    language: "Hinglish",
    hue: 330,
    facts: ["Runs client demos", "Coordinates your calendar for sales calls", "Final Orion deck is v3"],
  },
  {
    id: "c_neha",
    name: "Neha Kapoor",
    phone: "+91 98100 77420",
    company: "Peak Ventures",
    role: "Partner",
    relation: "investor",
    autonomy: "never",
    language: "English",
    hue: 265,
    facts: ["Board call at month-end", "Wants monthly MIS before the board call", "Asked about the hiring plan"],
  },
  {
    id: "c_vikram",
    name: "Vikram Bansal",
    phone: "+91 98999 30418",
    company: "Bansal & Co.",
    role: "Chartered Accountant",
    relation: "advisor",
    autonomy: "draft",
    language: "Hinglish",
    hue: 150,
    facts: ["Handles GST & TDS filings", "Q3 advance tax due 15 Dec", "Missed call earlier today"],
  },
  {
    id: "c_karan",
    name: "Karan Malhotra",
    phone: "+91 97170 66345",
    company: "Malhotra Warehousing",
    role: "COO",
    relation: "prospect",
    autonomy: "draft",
    language: "English",
    hue: 45,
    facts: ["Inbound lead from BNI chapter", "~1,200 inbound calls/day at Gurgaon warehouse", "Wants an on-site demo"],
  },
  {
    id: "c_sanjay",
    name: "Sanjay Gupta",
    phone: "+91 98110 90021",
    company: "Gupta Prints",
    role: "Owner",
    relation: "network",
    autonomy: "auto",
    language: "Hinglish",
    hue: 100,
    facts: ["BNI Industrial Chapter member", "Referred Deepak Arora (Arora Packaging)", "Prints marketing collateral"],
  },
  {
    id: "c_mom",
    name: "Harpreet Kaur",
    phone: "+91 98140 22118",
    company: "Family",
    role: "Mom",
    relation: "family",
    autonomy: "never",
    language: "Hindi",
    hue: 0,
    facts: ["Sunday family lunch — Bua ji visiting", "Sia never replies on family chats, only reminds you"],
  },
];

const weekday = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long" });

export function buildDemo() {
  const boardDay = weekday(at(3, 11, 0));
  const threads: Thread[] = [
    { id: "t_rahul", contactId: "c_rahul", unread: 1, ownerTookOver: false, summary: "Rahul wants to move tomorrow's 3pm pilot review to day-after 4pm (plant visit clash). Also asked you to bring the pilot pricing deck. Waiting on your approval." },
    { id: "t_priya", contactId: "c_priya", unread: 0, ownerTookOver: false, summary: "Priya confirmed the Orion Foods demo at 5pm today with deck v3. You asked for a 10-min sync after the demo — she agreed." },
    { id: "t_mom", contactId: "c_mom", unread: 1, ownerTookOver: false, summary: "Mom asked if you're coming for Sunday lunch — Bua ji is visiting. Sia doesn't reply on family chats; added a reminder for you." },
    { id: "t_neha", contactId: "c_neha", unread: 1, ownerTookOver: false, summary: `Neha (VIP) wants the November MIS before ${boardDay}'s board call and to discuss the hiring plan. Sia notified you and created a task — no auto-reply.` },
    { id: "t_amit", contactId: "c_amit", unread: 0, ownerTookOver: false, summary: "Amit emailed the revised fleet quote (₹4.2L/quarter, down from ₹4.8L). Sia acknowledged and promised feedback by tomorrow." },
    { id: "t_vikram", contactId: "c_vikram", unread: 0, ownerTookOver: false, summary: "Vikram needs approval for the Q3 advance tax payment of ₹1,85,000 to file today. Sia told him you'll confirm — approval pending." },
    { id: "t_sanjay", contactId: "c_sanjay", unread: 0, ownerTookOver: false, summary: "Sanjay confirmed tomorrow's 7am BNI chapter meeting. Sia confirmed your attendance and added it to the calendar." },
    { id: "t_karan", contactId: "c_karan", unread: 0, ownerTookOver: false, summary: "Inbound BNI lead. Sia's call qualified the lead: ~1,200 calls/day. Karan wants an on-site demo in Gurgaon — needs your call." },
  ];

  const m = (threadId: string, from: Message["from"], text: string, iso: string, note?: string): Message => ({
    id: `${threadId}_${iso}_${from}_${text.length}`,
    threadId,
    from,
    text,
    at: iso,
    note,
  });

  const messages: Message[] = [
    // Rahul
    m("t_rahul", "contact", "Hi Jasvinder ji, kal 3 baje wali meeting parso 4 baje kar sakte hain? Kal plant visit aa gaya hai.", minutesAgo(142)),
    m("t_rahul", "sia", "Namaste Rahul ji 🙏 Sia here, Jasvinder ki assistant. Main unse confirm karke aapko jaldi batati hoon.", minutesAgo(141)),
    m("t_rahul", "contact", "Sure, thanks. Pilot ka pricing deck bhi saath le aana please.", minutesAgo(137)),
    m("t_rahul", "sia", "Noted ✅ Deck ka reminder Jasvinder ko de diya hai.", minutesAgo(136)),
    // Priya
    m("t_priya", "contact", "Sia, aaj 5 baje wali Orion Foods demo ke liye sir ka deck final hai?", minutesAgo(74)),
    m("t_priya", "sia", "Haan Priya, final deck v3 hai — Drive me 'Demos/Q4' folder mein. Sir 4:50 tak join kar lenge 👍", minutesAgo(73)),
    m("t_priya", "owner", "Priya, demo ke baad 10 min sync karte hain.", minutesAgo(61)),
    m("t_priya", "contact", "Done sir 👍", minutesAgo(59)),
    // Mom
    m("t_mom", "contact", "Beta, Sunday lunch pe aa rahe ho na? Bua ji bhi aa rahi hain 😊", minutesAgo(34)),
    // Neha
    m("t_neha", "contact", `Hi Jasvinder, please share the November MIS before ${boardDay}'s board call. I'd also like 15 minutes on the hiring plan.`, minutesAgo(212), "VIP · Sia notified you instead of replying"),
    // Amit
    m("t_amit", "contact", "Revised quote mail kar diya hai — ₹4.2L per quarter. Ek baar dekh lena.", minutesAgo(305)),
    m("t_amit", "sia", "Thanks Amit ji! Jasvinder ko forward kar diya hai, kal tak feedback denge ✅", minutesAgo(303)),
    // Vikram
    m("t_vikram", "contact", "Jasvinder ji, Q3 advance tax ₹1,85,000 banta hai. Approve kar dijiye toh aaj hi file kar deta hoon.", minutesAgo(395)),
    m("t_vikram", "sia", "Vikram ji, noted 🙏 Payment approval ke liye Jasvinder ko bhej diya hai, jaldi confirm karti hoon.", minutesAgo(393)),
    // Sanjay
    m("t_sanjay", "contact", "BNI meeting kal subah 7 baje hai, aa rahe ho na?", at(-1, 19, 12)),
    m("t_sanjay", "sia", "Haan Sanjay ji, Jasvinder confirm hain ✅ Calendar mein add kar diya hai.", at(-1, 19, 13)),
    m("t_sanjay", "contact", "Badhiya 👍 Aur Deepak Arora ka number bhej raha hoon, unko IVR chahiye.", at(-1, 19, 20)),
    // Karan
    m("t_karan", "contact", "Hello, got your number from the BNI chapter. We're looking at voice automation for our warehouse helpline.", at(-2, 11, 5)),
    m("t_karan", "sia", "Hi Karan, thanks for reaching out! I'm Sia, Jasvinder's assistant. Could I give you a quick call to understand your call volumes?", at(-2, 11, 40), "Sent after your approval"),
    m("t_karan", "contact", "Sure, call me tomorrow morning.", at(-2, 11, 52)),
  ];

  const calls: Call[] = [
    {
      id: "call_karan",
      contactId: "c_karan",
      direction: "outbound",
      purpose: "Qualify inbound lead & propose demo",
      status: "completed",
      startedAt: minutesAgo(104),
      durationSec: 318,
      sentiment: "positive",
      outcome: "Needs your decision",
      summary:
        "Karan runs a Gurgaon warehouse handling ~1,200 inbound calls/day, mostly order-status queries. Current IVR has 30% drop-off. He wants an on-site demo at the warehouse day-after-tomorrow at 11am so his ops head can attend. Sia said she'd confirm with Jasvinder.",
      transcript: [
        { speaker: "sia", text: "Hi Karan, this is Sia calling on behalf of Jasvinder Singh from Ravan AI. Is this a good time?" },
        { speaker: "contact", text: "Yes, go ahead. Thanks for calling back." },
        { speaker: "sia", text: "You mentioned voice automation for your warehouse helpline. Roughly how many calls do you get in a day?" },
        { speaker: "contact", text: "Around twelve hundred. Mostly drivers and clients asking order status." },
        { speaker: "sia", text: "Got it. And how is the current IVR performing?" },
        { speaker: "contact", text: "Honestly not great, about thirty percent people just hang up." },
        { speaker: "sia", text: "That's a perfect fit for what we do. Would you like a demo with Jasvinder?" },
        { speaker: "contact", text: "Yes, but on-site please — parso 11 baje at our Gurgaon warehouse, my ops head should see it." },
        { speaker: "sia", text: "Understood. Let me confirm with Jasvinder and I'll WhatsApp you within the hour." },
        { speaker: "contact", text: "Perfect, thanks Sia." },
      ],
      analysis: [
        { label: "Outcome", value: "needs_owner" },
        { label: "Call volume", value: "~1,200 / day" },
        { label: "Pain point", value: "30% IVR drop-off" },
        { label: "Requested slot", value: "Day after tomorrow, 11:00 AM" },
        { label: "Location", value: "Malhotra Warehousing, Sector 37, Gurgaon" },
        { label: "Question for you", value: "OK to do an on-site demo in Gurgaon?" },
      ],
    },
    {
      id: "call_vikram",
      contactId: "c_vikram",
      direction: "outbound",
      purpose: "Remind about TDS documents",
      status: "no_answer",
      startedAt: minutesAgo(330),
      durationSec: 0,
      sentiment: "neutral",
      outcome: "No answer · WhatsApp sent instead",
      summary: "Vikram didn't pick up. Sia followed up on WhatsApp; he replied about the advance tax payment instead.",
      transcript: [],
      analysis: [
        { label: "Outcome", value: "no_answer" },
        { label: "Retry", value: "Switched to WhatsApp" },
      ],
    },
    {
      id: "call_amit",
      contactId: "c_amit",
      direction: "outbound",
      purpose: "Follow up on revised fleet quote",
      status: "completed",
      startedAt: at(-1, 16, 10),
      durationSec: 222,
      sentiment: "positive",
      outcome: "Commitment captured",
      summary:
        "Amit agreed to cut the fleet quote from ₹4.8L to ₹4.2L per quarter if we sign for two quarters. He promised to email the revised quote by tomorrow noon and asked for a short review call afterwards.",
      transcript: [
        { speaker: "sia", text: "Namaste Amit ji, Sia bol rahi hoon, Jasvinder Singh ki assistant. Fleet quote ke baare mein follow-up tha." },
        { speaker: "contact", text: "Haan haan, boliye." },
        { speaker: "sia", text: "Jasvinder ji ko ₹4.8 lakh thoda zyada lag raha hai. Kuch flexibility ho sakti hai?" },
        { speaker: "contact", text: "Agar do quarter ka commitment ho toh ₹4.2 tak aa sakte hain." },
        { speaker: "sia", text: "Yeh achha hai. Kya aap revised quote mail kar denge?" },
        { speaker: "contact", text: "Kal dopahar 12 baje tak bhej deta hoon. Phir ek chhoti call kar lete hain." },
        { speaker: "sia", text: "Perfect, main review call schedule kar deti hoon. Dhanyavaad!" },
      ],
      analysis: [
        { label: "Outcome", value: "done" },
        { label: "New price", value: "₹4.2L / quarter (2-quarter lock-in)" },
        { label: "Promise (them)", value: "Revised quote by tomorrow 12 PM" },
        { label: "Next step", value: "Review call — proposed" },
      ],
    },
    {
      id: "call_sanjay",
      contactId: "c_sanjay",
      direction: "inbound",
      purpose: "Inbound — BNI referral",
      status: "completed",
      startedAt: at(-1, 18, 40),
      durationSec: 96,
      sentiment: "positive",
      outcome: "Referral captured",
      summary:
        "Sanjay called while you were in a meeting. He's referring Deepak Arora (Arora Packaging) who needs an IVR for 3 plants. Sia created a task to call Deepak and confirmed your BNI attendance.",
      transcript: [
        { speaker: "sia", text: "Hello, Jasvinder Singh ka phone. Main Sia, unki assistant. Woh abhi meeting mein hain, main aapki madad kar sakti hoon?" },
        { speaker: "contact", text: "Arre Sia ji, Sanjay bol raha hoon BNI se. Ek referral hai — Deepak Arora, Arora Packaging. Unko IVR chahiye." },
        { speaker: "sia", text: "Bahut badhiya! Main unka number note kar leti hoon aur kal unko call schedule kar deti hoon." },
        { speaker: "contact", text: "Haan, aur kal BNI meeting mein Jasvinder aa rahe hain na?" },
        { speaker: "sia", text: "Ji, woh confirm hain. Kal subah 7 baje milte hain!" },
      ],
      analysis: [
        { label: "Outcome", value: "done" },
        { label: "Referral", value: "Deepak Arora — Arora Packaging (3 plants)" },
        { label: "Task created", value: "Call Deepak Arora" },
      ],
    },
  ];

  const meetings: Meeting[] = [
    { id: "m_standup", title: "Team stand-up", contactIds: ["c_priya"], start: at(0, 10, 0), end: at(0, 10, 30), location: "Google Meet", mode: "video", status: "confirmed", arrangedBy: "owner" },
    { id: "m_orion", title: "Orion Foods demo", contactIds: ["c_priya"], start: at(0, 17, 0), end: at(0, 17, 45), location: "Google Meet", mode: "video", status: "confirmed", arrangedBy: "sia", notes: "Deck v3 in Demos/Q4. 10-min sync with Priya after." },
    { id: "m_bni", title: "BNI Industrial Chapter", contactIds: ["c_sanjay"], start: at(1, 7, 0), end: at(1, 9, 0), location: "Radisson, Paschim Vihar", mode: "in_person", status: "confirmed", arrangedBy: "sia" },
    { id: "m_rahul", title: "Pilot review — Mehta Steels", contactIds: ["c_rahul"], start: at(1, 15, 0), end: at(1, 16, 0), location: "Mehta Steels, Bawana", mode: "in_person", status: "confirmed", arrangedBy: "sia", notes: "Bring pilot pricing deck." },
    { id: "m_amit", title: "Fleet quote review", contactIds: ["c_amit"], start: at(2, 12, 0), end: at(2, 12, 30), location: "Phone call", mode: "phone", status: "proposed", arrangedBy: "sia" },
    { id: "m_neha", title: "Board call — Peak Ventures", contactIds: ["c_neha"], start: at(3, 11, 0), end: at(3, 12, 0), location: "Zoom", mode: "video", status: "confirmed", arrangedBy: "owner", notes: "Share November MIS before." },
    { id: "m_gym", title: "Deep work block", contactIds: [], start: at(2, 9, 30), end: at(2, 11, 30), location: "—", mode: "in_person", status: "confirmed", arrangedBy: "owner" },
  ];

  const approvals: Approval[] = [
    {
      id: "a_rahul",
      contactId: "c_rahul",
      title: "Reschedule pilot review",
      question: "Rahul wants to move tomorrow 3pm → day-after 4pm (plant visit clash). Day-after 4pm is free.",
      context: "WhatsApp · Mehta Steels pilot review",
      source: "whatsapp",
      status: "pending",
      createdAt: minutesAgo(140),
      options: [
        {
          id: "ok",
          label: "Approve day-after 4pm",
          primary: true,
          reply: "Rahul ji, Jasvinder ne confirm kar diya hai ✅ Parso 4 baje, aapke Bawana office mein. Pricing deck saath hoga 👍",
          effects: [{ type: "meeting_update", meetingId: "m_rahul", start: at(2, 16, 0), end: at(2, 17, 0), status: "confirmed" }],
        },
        { id: "keep", label: "Keep tomorrow 3pm", reply: "Rahul ji, Jasvinder kal 3 baje hi prefer karenge — kya plant visit thoda shift ho sakta hai? 🙏" },
        {
          id: "alt",
          label: `Offer ${weekday(at(3, 11, 0)).slice(0, 3)} 11am`,
          reply: `Rahul ji, parso Jasvinder thode busy hain. Kya ${weekday(at(3, 11, 0))} 11 baje chalega?`,
          effects: [{ type: "meeting_update", meetingId: "m_rahul", start: at(3, 11, 0), end: at(3, 12, 0), status: "proposed" }],
        },
      ],
    },
    {
      id: "a_vikram",
      contactId: "c_vikram",
      title: "Approve ₹1,85,000 advance tax",
      question: "Vikram needs approval to pay Q3 advance tax of ₹1,85,000 today. Money always needs you.",
      context: "WhatsApp · Bansal & Co.",
      source: "whatsapp",
      status: "pending",
      createdAt: minutesAgo(392),
      options: [
        {
          id: "pay",
          label: "Approve payment",
          primary: true,
          reply: "Vikram ji, Jasvinder ne approve kar diya hai ✅ Aaj file kar dijiye aur challan WhatsApp kar dijiye please.",
          effects: [{ type: "task_create", title: "Collect advance tax challan from Vikram", contactId: "c_vikram", due: at(1, 18, 0) }],
        },
        { id: "breakup", label: "Ask for breakup", reply: "Vikram ji, kya ek baar calculation ka breakup share kar sakte hain? Phir Jasvinder approve kar denge." },
        { id: "hold", label: "Hold till Monday", reply: "Vikram ji, Jasvinder Monday ko confirm karenge. Deadline 15 tak hai na?" },
      ],
    },
    {
      id: "a_karan",
      contactId: "c_karan",
      title: "On-site demo in Gurgaon?",
      question: "From Sia's call: Karan wants an on-site demo at his Gurgaon warehouse day-after-tomorrow 11am. You're free 11–1.",
      context: "Call · 5m 18s · Malhotra Warehousing",
      source: "call",
      status: "pending",
      createdAt: minutesAgo(98),
      options: [
        {
          id: "yes",
          label: "Yes, go on-site",
          primary: true,
          reply: "Hi Karan, Jasvinder confirms the on-site demo ✅ Day-after-tomorrow, 11am at your Sector 37 warehouse. Calendar invite on the way.",
          effects: [
            { type: "meeting_create", meeting: { title: "On-site demo — Malhotra Warehousing", contactIds: ["c_karan"], start: at(2, 11, 0), end: at(2, 12, 30), location: "Sector 37, Gurgaon", mode: "in_person", status: "confirmed", arrangedBy: "sia" } },
            { type: "task_create", title: "Prepare warehouse demo flow for Karan", due: at(1, 20, 0) },
          ],
        },
        { id: "video", label: "Offer video demo", reply: "Hi Karan, would a video demo work first? Jasvinder can then visit for the pilot. How about day-after 11am on Google Meet?" },
        { id: "later", label: "Next week", reply: "Hi Karan, Jasvinder is travelling this week. Could we do the on-site demo early next week?" },
      ],
    },
  ];

  const tasks: Task[] = [
    { id: "tk1", title: "Review Amit's revised fleet quote", status: "todo", due: at(1, 12, 0), contactId: "c_amit", source: "whatsapp", priority: "high", assignee: "me" },
    { id: "tk2", title: "Send November MIS to Neha", status: "todo", due: at(2, 18, 0), contactId: "c_neha", source: "whatsapp", priority: "high", assignee: "me" },
    { id: "tk3", title: "Reply to Mom about Sunday lunch", status: "todo", due: at(0, 21, 0), contactId: "c_mom", source: "whatsapp", priority: "med", assignee: "me" },
    { id: "tk4", title: "Call Deepak Arora (BNI referral)", status: "todo", due: at(1, 11, 0), contactId: "c_sanjay", source: "call", priority: "med", assignee: "sia" },
    { id: "tk5", title: "Bring pilot pricing deck for Mehta Steels", status: "doing", due: at(1, 14, 0), contactId: "c_rahul", source: "whatsapp", priority: "med", assignee: "me" },
    { id: "tk6", title: "Share call-volume data", status: "todo", due: at(2, 17, 0), contactId: "c_karan", source: "call", priority: "low", assignee: "them" },
    { id: "tk7", title: "Finalise Orion Foods demo deck", status: "done", due: at(0, 16, 0), contactId: "c_priya", source: "whatsapp", priority: "high", assignee: "them" },
    { id: "tk8", title: "Book Delhi → Mumbai flight for 12th", status: "done", due: at(-1, 18, 0), source: "owner", priority: "med", assignee: "sia" },
  ];

  const activity: Activity[] = [
    { id: "ac1", at: minutesAgo(34), kind: "whatsapp", text: "Mom asked about Sunday lunch — family chat, reminder added for you", contactId: "c_mom", href: "/inbox?c=c_mom" },
    { id: "ac2", at: minutesAgo(73), kind: "whatsapp", text: "Replied to Priya with the final Orion deck location", contactId: "c_priya", href: "/inbox?c=c_priya" },
    { id: "ac3", at: minutesAgo(98), kind: "approval", text: "Asked you: on-site demo for Karan in Gurgaon?", contactId: "c_karan", href: "/approvals" },
    { id: "ac4", at: minutesAgo(104), kind: "call", text: "Called Karan Malhotra — lead qualified, 5m 18s", contactId: "c_karan", href: "/calls?id=call_karan" },
    { id: "ac5", at: minutesAgo(140), kind: "approval", text: "Asked you: Rahul wants to reschedule the pilot review", contactId: "c_rahul", href: "/approvals" },
    { id: "ac6", at: minutesAgo(212), kind: "system", text: "VIP message from Neha — notified you, created MIS task", contactId: "c_neha", href: "/inbox?c=c_neha" },
    { id: "ac7", at: minutesAgo(303), kind: "whatsapp", text: "Acknowledged Amit's revised quote, promised feedback by tomorrow", contactId: "c_amit", href: "/inbox?c=c_amit" },
    { id: "ac8", at: minutesAgo(330), kind: "call", text: "Called Vikram — no answer, switched to WhatsApp", contactId: "c_vikram", href: "/calls?id=call_vikram" },
    { id: "ac9", at: at(-1, 18, 41), kind: "task", text: "Created task: Call Deepak Arora (referral from Sanjay)", contactId: "c_sanjay", href: "/tasks" },
    { id: "ac10", at: at(-1, 16, 14), kind: "meeting", text: "Proposed fleet quote review with Amit", contactId: "c_amit", href: "/meetings" },
  ];

  const jobs: Job[] = [];

  return { threads, messages, calls, meetings, approvals, tasks, activity, jobs };
}

export const defaultSettings: Settings = {
  siaActive: true,
  quietStart: "21:00",
  quietEnd: "08:30",
  briefingTime: "08:00",
  digestTime: "19:30",
  maxCallsPerDay: 25,
  defaultAutonomy: "draft",
  signature: "— Sia, Jasvinder's assistant",
  live: true,
  availability: {
    days: [1, 2, 3, 4, 5, 6],
    windows: [
      { start: "11:00", end: "13:00" },
      { start: "15:00", end: "18:00" },
    ],
    meetingMins: 60,
    bufferMins: 15,
    minNoticeHours: 24,
  },
};
