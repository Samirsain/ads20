"use client";

import React from "react";
import { BarChart3 } from "lucide-react";

// Owner copy. "Multiple Withdrawal Options" is dropped here (on record in globals.css): the payout band lists every method.
const METRICS = ["Clicks", "Unique visitors", "Conversions", "Revenue", "EPC", "CTR"];

const FEATURES_DATA = [
  {
    title: "Easy Link Creation",
    description: "Apni custom tracking link sirf ek click me create karein aur foran traffic send karna shuru karein.",
  },
  {
    title: "Smart Campaign Matching",
    description: "Ads2Pub ka core system automatic relevant campaigns par traffic route karta hai taaki highest conversions aur maximum profit mile.",
  },
  {
    title: "Fast & Transparent Tracking",
    description: "Advanced redirect techniques ensure karti hain ki aapka single click bhi leak na ho, pure accuracy guarantee ke sath.",
  },
  {
    title: "Dedicated Publisher Support",
    description: "Kisi bhi problem ya payout setup ke liye 24/7 dedicated support desk. Aapka business, hamari priority.",
  },
];

export default function Features() {
  return (
    <section id="features" className="section border-t border-rule">
      <div className="container-x grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-5">
          <p className="reveal eyebrow mb-3">Features</p>
          <h2 className="reveal text-section text-ink">Smarter monetization, faster payouts</h2>
          <p className="reveal mt-5 text-lead text-ink-2" style={{ "--i": 1 } as React.CSSProperties}>
            Ads2Pub aapke traffic ko optimization technology se analyze karta hai aur campaigns se connect karta hai.
          </p>
        </div>

        <div className="lg:col-span-7">
          {/* Lead capability: what the publisher watches every day */}
          <div className="reveal border-t-4 border-accent pt-6">
            <h3 className="flex items-center gap-3 text-subhead font-bold text-ink">
              <BarChart3 className="h-6 w-6 text-accent" aria-hidden />
              Real-Time Reporting
            </h3>
            <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-ink-2">
              Total clicks, unique visitors, conversions, revenue, EPC aur CTR ko live dashboard me dynamic updates ke sath track karein.
            </p>
            <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2" aria-label="Tracked metrics">
              {METRICS.map((m) => (
                <li key={m} className="font-display text-title font-semibold text-ink">
                  {m}
                </li>
              ))}
            </ul>
          </div>

          <dl className="mt-10 grid grid-cols-1 gap-x-10 sm:grid-cols-2">
            {FEATURES_DATA.map((feature, index) => (
              <div key={feature.title} className="reveal border-t border-rule py-5" style={{ "--i": index % 2 } as React.CSSProperties}>
                <dt className="text-base font-semibold text-ink">{feature.title}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-ink-2">{feature.description}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
