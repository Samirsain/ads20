"use client";

import React from "react";
import { Link, BarChart3, Shuffle, Wallet, CheckSquare, Zap } from "lucide-react";

const FEATURES_DATA = [
  {
    icon: Link,
    title: "Easy Link Creation",
    description: "Apni custom tracking link sirf ek click me create karein aur foran traffic send karna shuru karein.",
  },
  {
    icon: BarChart3,
    title: "Real-Time Reporting",
    description: "Total clicks, unique visitors, conversions, revenue, EPC aur CTR ko live dashboard me dynamic updates ke sath track karein.",
  },
  {
    icon: Shuffle,
    title: "Smart Campaign Matching",
    description: "Ads2Pub ka core system automatic relevant campaigns par traffic route karta hai taaki highest conversions aur maximum profit mile.",
  },
  {
    icon: Wallet,
    title: "Multiple Withdrawal Options",
    description: "USDT, Binance Pay, PayPal, Bank Transfer, Wise, Skrill aur Payoneer jaise local aur global options ke sath paid rahein.",
  },
  {
    icon: Zap,
    title: "Fast & Transparent Tracking",
    description: "Advanced redirect techniques ensure karti hain ki aapka single click bhi leak na ho, pure accuracy guarantee ke sath.",
  },
  {
    icon: CheckSquare,
    title: "Dedicated Publisher Support",
    description: "Kisi bhi problem ya payout setup ke liye 24/7 dedicated support desk. Aapka business, hamari priority.",
  },
];

export default function Features() {
  return (
    <section id="features" className="section border-t border-rule">
      <div className="container-x">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
          <h2 className="reveal text-section text-ink lg:col-span-5">Why choose Ads2Pub</h2>
          <p className="reveal text-lead text-ink-2 lg:col-span-6 lg:col-start-7 lg:pt-2" style={{ "--i": 1 } as React.CSSProperties}>
            Smarter monetization, faster payouts. Ads2Pub aapke traffic ko optimization technology se analyze karta hai aur campaigns se connect karta hai.
          </p>
        </div>

        <ul className="mt-12 grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES_DATA.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <li key={feature.title} className="reveal border-t border-rule py-7" style={{ "--i": index % 3 } as React.CSSProperties}>
                <h3 className="flex items-center gap-2.5 text-title font-semibold text-ink">
                  <Icon className="h-5 w-5 shrink-0 text-accent" aria-hidden />
                  {feature.title}
                </h3>
                <p className="mt-3 text-base leading-relaxed text-ink-2">{feature.description}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
