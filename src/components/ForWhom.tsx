import React from "react";
import Link from "next/link";
import { ArrowRight, Users, Crosshair, Receipt, Link2, Wallet, BarChart3 } from "lucide-react";

const SIDES = [
  {
    id: "advertise",
    title: "Advertisers",
    tagline: "Real social reach, billed per valid visit.",
    cta: { href: "/advertiser/register", label: "Create advertiser account" },
    cards: [
      {
        icon: Users,
        title: "Real social traffic",
        body: "Publishers promote your campaign on Telegram, WhatsApp, Facebook, Instagram, YouTube and X. Anti-fraud checks drop bot and invalid clicks.",
      },
      {
        icon: Crosshair,
        title: "Targeting & full budget control",
        body: "Target by country and device (Android, iOS, desktop), set your CPM, daily and total budgets, and pause any time.",
      },
      {
        icon: Receipt,
        title: "Pay per 1,000 valid visits",
        body: "Your CPM is charged only for unique, targeted visits. Every campaign is reviewed before it goes live.",
      },
    ],
  },
  {
    id: "publishers",
    title: "Publishers",
    tagline: "Monetize social traffic, paid out daily.",
    cta: { href: "/publisher/register", label: "Sign up as publisher" },
    cards: [
      {
        icon: Link2,
        title: "One link, smart campaign matching",
        body: "Ek tracking link banayein. Ads2Pub traffic ko best-converting campaign par route karta hai.",
      },
      {
        icon: Wallet,
        title: "Next-day settlement, daily payouts",
        body: "$15 minimum, paid 12:00 to 2:00 PM IST via USDT, Binance Pay, PayPal, bank transfer and more.",
      },
      {
        icon: BarChart3,
        title: "Real-time reporting",
        body: "Clicks, unique visitors, conversions, revenue, EPC aur CTR live dashboard me.",
      },
    ],
  },
];

export default function ForWhom() {
  return (
    <section id="for-whom" className="section">
      <div className="container-x">
        <div className="mx-auto max-w-[60ch] text-center">
          <p className="reveal eyebrow justify-center">For Whom</p>
          <h2 className="reveal mt-3 text-section text-ink" style={{ "--i": 1 } as React.CSSProperties}>
            One platform, built for both sides of social traffic
          </h2>
          <p className="reveal mt-5 text-lead text-ink-2" style={{ "--i": 2 } as React.CSSProperties}>
            Ads2Pub connects advertisers and publishers through tracked links, smart campaign matching and daily settlement.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {SIDES.map((side, s) => (
            <div key={side.id} id={side.id} className="reveal scroll-mt-24 flex flex-col rounded-card bg-paper-2 p-6 sm:p-8" style={{ "--i": s } as React.CSSProperties}>
              <h3 className="text-subhead font-bold text-ink">{side.title}</h3>
              <p className="mt-1 text-base text-ink-2">{side.tagline}</p>
              <ul className="mt-6 grid gap-3">
                {side.cards.map(({ icon: Icon, title, body }) => (
                  <li key={title} className="card flex gap-4 p-5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-accent-subtle text-accent">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <div>
                      <p className="text-base font-semibold text-ink">{title}</p>
                      <p className="mt-1 text-sm leading-relaxed text-ink-2">{body}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <Link href={side.cta.href} className="link-arrow mt-6 self-start py-2">
                {side.cta.label}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
