"use client";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

const GROUPS: { title: string; items: { q: string; a: string }[] }[] = [
  {
    title: "Trading",
    items: [
      { q: "How do I place a market order?", a: "Open Market Watch, click a symbol to open the detail page, then use the New Order ticket. Choose BUY or SELL, set volume, optional SL/TP, and submit." },
      { q: "How do I close a position?", a: "Go to Open Positions, click the Close action on the row, confirm volume and price (at-market by default), and submit." },
      { q: "Why is my order pending?", a: "Pending orders wait for price to reach your limit/stop. They stay in the Orders page until triggered, expired, or cancelled." },
    ],
  },
  {
    title: "Accounts",
    items: [
      { q: "How do I change my leverage?", a: "Leverage changes are broker-controlled. Open Leverage & Settings and request the change via a support ticket — your broker will review against risk policy." },
      { q: "Why is my account frozen?", a: "Frozen accounts cannot place new orders. Check Notices / Restrictions for the reason, then contact support if unclear." },
    ],
  },
  {
    title: "Funds",
    items: [
      { q: "How long do deposits take?", a: "Card and crypto deposits usually settle within minutes. Bank transfers may take 1–3 business days depending on your region." },
      { q: "How do I withdraw?", a: "Use Funds → Withdraw, select the source account and destination, and submit. The broker reviews and approves before funds leave." },
    ],
  },
  {
    title: "Security",
    items: [
      { q: "Can I enable two-factor auth?", a: "Self-service 2FA enrollment is rolling out; in the meantime open a ticket and your broker can enable it for you." },
      { q: "What do I do if I see an unfamiliar sign-in?", a: "Open a P1 support ticket immediately and change your password. Your broker will also review our security audit trail for anomalies." },
    ],
  },
];

export default function Page() {
  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Support", "Help Center"]} title="Help Center" />
      <Card>
        <CardHeader title="Getting Help" subtitle="Short answers to common questions — open a ticket for anything else" />
        <CardBody className="text-xs text-fgdim">
          Can&apos;t find what you need?{" "}
          <Link href="/support/tickets" className="text-brand-400 hover:underline">Open a support ticket</Link>{" "}
          and a broker support agent will respond within your tenant&apos;s SLA.
        </CardBody>
      </Card>

      {GROUPS.map((g) => (
        <Card key={g.title}>
          <CardHeader title={g.title} />
          <CardBody className="p-0">
            <ul className="divide-y divide-line text-xs">
              {g.items.map((it) => (
                <li key={it.q} className="px-3 py-2">
                  <div className="font-medium">{it.q}</div>
                  <div className="mt-0.5 text-fgdim">{it.a}</div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
