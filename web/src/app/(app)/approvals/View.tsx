"use client";

import { BellRing, MessageCircle, ShieldCheck, Smartphone } from "lucide-react";
import { useSia } from "@/lib/store";
import { ApprovalCard } from "@/components/Agent";
import { AUTONOMY, Card, CardHeader, Empty, PageHeader } from "@/components/ui";

export function ApprovalsPage() {
  const approvals = useSia((s) => s.approvals);
  const pending = approvals.filter((a) => a.status === "pending").sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  const done = approvals.filter((a) => a.status === "answered").sort((a, b) => +new Date(b.answeredAt!) - +new Date(a.answeredAt!));

  return (
    <div>
      <PageHeader
        eyebrow="Human in the loop"
        title="Decisions waiting on you"
        desc="When Sia isn't sure — money, commitments, VIPs, new contacts or a change of plan — she tells the other person “let me confirm”, asks you here and on WhatsApp, then confirms back."
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_320px] [&>*]:min-w-0">
        <div className="space-y-3">
          {pending.length === 0 ? (
            <Card>
              <Empty icon={<ShieldCheck size={20} />} title="You're all caught up" desc="New decisions will show up here and as a WhatsApp message in your “Message yourself” chat." />
            </Card>
          ) : (
            pending.map((a) => <ApprovalCard key={a.id} a={a} />)
          )}

          {done.length > 0 && (
            <>
              <h2 className="pt-6 font-display text-lg font-semibold text-ink-900">Answered</h2>
              {done.map((a) => (
                <ApprovalCard key={a.id} a={a} compact />
              ))}
            </>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Also on your phone" icon={<Smartphone size={15} />} />
            <div className="px-5 pb-5">
              <div className="rounded-2xl bg-[#efeae2] p-3">
                <div className="mb-2 text-center text-[10px] font-medium text-ink-500">Message yourself</div>
                <div className="ml-auto max-w-[90%] rounded-xl rounded-tr-sm bg-[#d9fdd3] p-2.5 text-[12px] leading-relaxed text-ink-900 shadow-sm">
                  <b>Sia · A12</b>
                  <br />
                  Rahul wants to move tomorrow 3pm → day-after 4pm. You&apos;re free.
                  <br />
                  <br />
                  1 = OK · 2 = Keep tomorrow · 3 = Offer another day
                </div>
                <div className="mt-2 max-w-[40%] rounded-xl rounded-tl-sm bg-white p-2 text-[12px] shadow-sm">1</div>
                <div className="mt-2 ml-auto max-w-[90%] rounded-xl rounded-tr-sm bg-[#d9fdd3] p-2.5 text-[12px] text-ink-900 shadow-sm">✅ Done — confirmed with Rahul.</div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-ink-500">
                Reply with a number, quote the message, or type your own words — Sia relays it politely.
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title="When does Sia ask?" icon={<BellRing size={15} />} />
            <ul className="space-y-2.5 px-5 pb-5 text-[13px] text-ink-700">
              {[
                "Money — payments, pricing, discounts",
                "Commitments on your behalf (deadlines, deliverables)",
                "Rescheduling or cancelling your meetings",
                "Anyone set to “Draft first” or “Notify only”",
                "Unknown numbers & first-time contacts",
                "Anything she isn't confident about",
              ].map((x) => (
                <li key={x} className="flex gap-2">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                  {x}
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Autonomy levels" icon={<MessageCircle size={15} />} />
            <div className="space-y-2 px-5 pb-5">
              {Object.values(AUTONOMY).map((a) => (
                <div key={a.label} className="rounded-xl bg-cream-100 px-3 py-2">
                  <p className="text-[13px] font-semibold text-ink-900">{a.label}</p>
                  <p className="text-xs text-ink-500">{a.desc}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
