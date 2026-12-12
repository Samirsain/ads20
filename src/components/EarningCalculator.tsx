"use client";

import React, { useState } from "react";
import Image from "next/image";
import { HelpCircle } from "lucide-react";

const PLATFORM_DEFAULTS: Record<string, { name: string; label: string; payout: number; iconPath: string }> = {
  telegram: { name: "Telegram Channel / Group", label: "Telegram", payout: 350, iconPath: "/telegram-logo.png" },
  whatsapp: { name: "WhatsApp Group / Status", label: "WhatsApp", payout: 300, iconPath: "/whatsapp-logo.png" },
  facebook: { name: "Facebook Pages / Groups", label: "Facebook", payout: 250, iconPath: "/facebook-logo.png" },
  instagram: { name: "Instagram Bio / Stories", label: "Instagram", payout: 400, iconPath: "/instagram-logo.png" },
  youtube: { name: "YouTube Description / Community", label: "YouTube", payout: 500, iconPath: "/youtube-logo.png" },
  twitter: { name: "X (Twitter) Feed", label: "X (Twitter)", payout: 300, iconPath: "/x-logo.svg" },
};

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function EarningCalculator() {
  const [platform, setPlatform] = useState("telegram");
  const [registrations, setRegistrations] = useState(20);
  const [payout, setPayout] = useState(350);

  // Picking a source also loads its default payout (was a sync effect; same behaviour, one render).
  const selectPlatform = (key: string) => {
    setPlatform(key);
    setPayout(PLATFORM_DEFAULTS[key].payout);
  };

  // Calculations
  const dailyEarnings = registrations * payout;
  const weeklyEarnings = dailyEarnings * 7;
  const monthlyEarnings = dailyEarnings * 30;

  return (
    <section id="calculator" className="section border-t border-rule bg-paper-2">
      <div className="container-x">
        <div className="max-w-[60ch]">
          <p className="reveal eyebrow mb-3">How much?</p>
          <h2 className="reveal text-section text-ink">Monetization calculator</h2>
          <p className="reveal mt-5 text-lead text-ink-2" style={{ "--i": 1 } as React.CSSProperties}>
            Apne traffic source ke mutabik expected daily registrations aur per-conversion payout select karke earning estimate check karein.
          </p>
        </div>

        <div className="reveal card mt-10 grid grid-cols-1 overflow-hidden shadow-card lg:grid-cols-12" style={{ "--i": 2 } as React.CSSProperties}>
          {/* Inputs */}
          <div className="space-y-8 p-6 sm:p-8 lg:col-span-7">
            <fieldset>
              <legend className="label">Select traffic source</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {Object.entries(PLATFORM_DEFAULTS).map(([key, details]) => {
                  const selected = platform === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={selected}
                      title={details.name}
                      onClick={() => selectPlatform(key)}
                      className={`flex min-h-11 items-center gap-2.5 rounded-btn border px-3 text-left text-sm font-medium transition-colors duration-[var(--dur-hover)] ${
                        selected
                          ? "border-accent bg-accent-subtle text-ink"
                          : "border-rule bg-paper text-ink-2 hover:border-rule-strong hover:text-ink"
                      }`}
                    >
                      <Image src={details.iconPath} alt="" width={20} height={20} className="h-5 w-5 rounded-full object-contain" aria-hidden />
                      <span className="truncate">{details.label}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <label htmlFor="calc-registrations" className="label mb-0">
                  Daily successful registrations
                </label>
                <span className="text-sm font-semibold text-ink num">{registrations} signups / day</span>
              </div>
              <input
                id="calc-registrations"
                type="range"
                min="1"
                max="500"
                step="1"
                value={registrations}
                onChange={(e) => setRegistrations(parseInt(e.target.value))}
                className="mt-3 w-full cursor-pointer accent-accent"
              />
              <div className="mt-1 flex justify-between text-xs text-muted num">
                <span>1 register</span>
                <span>100</span>
                <span>250</span>
                <span>500 signups / day</span>
              </div>
            </div>

            <div>
              <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <span className="flex items-center gap-1.5">
                  <label htmlFor="calc-payout" className="label mb-0">
                    Payout per registration (USD)
                  </label>
                  <span className="group relative inline-flex">
                    <button type="button" aria-describedby="payout-help" className="-m-1 rounded-full p-1 text-muted hover:text-ink" aria-label="About payout per registration">
                      <HelpCircle className="h-4 w-4" aria-hidden />
                    </button>
                    <span
                      id="payout-help"
                      role="tooltip"
                      className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-56 -translate-x-1/2 rounded-btn bg-charcoal px-3 py-2 text-xs leading-relaxed text-on-dark opacity-0 transition-opacity duration-[var(--dur-hover)] group-focus-within:opacity-100 group-hover:opacity-100"
                    >
                      Registration hone par milne wala reward amount. Har campaign ka reward rate different hota hai.
                    </span>
                  </span>
                </span>
                <span className="text-sm font-semibold text-ink num">${payout}</span>
              </div>
              <input
                id="calc-payout"
                type="range"
                min="50"
                max="1500"
                step="10"
                value={payout}
                onChange={(e) => setPayout(parseInt(e.target.value))}
                className="mt-3 w-full cursor-pointer accent-accent"
              />
              <div className="mt-1 flex justify-between text-xs text-muted num">
                <span>$50</span>
                <span>$500</span>
                <span>$1,500 per signup</span>
              </div>
            </div>
          </div>

          {/* Results */}
          <div className="flex flex-col justify-between border-t border-rule bg-paper-2/60 p-6 sm:p-8 lg:col-span-5 lg:border-l lg:border-t-0">
            <div>
              <p className="text-sm font-medium text-ink-2">Estimated revenue (USD)</p>
              <dl className="mt-4 divide-y divide-rule" aria-live="polite">
                <div className="flex items-baseline justify-between py-4">
                  <dt className="text-sm text-ink-2">Daily income</dt>
                  <dd className="font-display text-title font-semibold text-ink num">{usd(dailyEarnings)}</dd>
                </div>
                <div className="flex items-baseline justify-between py-4">
                  <dt className="text-sm text-ink-2">Weekly payout</dt>
                  <dd className="font-display text-figure font-semibold text-accent num">{usd(weeklyEarnings)}</dd>
                </div>
                <div className="flex items-baseline justify-between py-4">
                  <dt className="text-sm text-ink-2">Monthly earnings</dt>
                  <dd className="font-display text-title font-semibold text-ink num">{usd(monthlyEarnings)}</dd>
                </div>
              </dl>
            </div>
            <p className="mt-6 border-t border-rule pt-4 text-sm text-ink-2">
              Daily payouts are processed between 12:00 PM and 2:00 PM IST. Minimum withdrawal: $15.00 USD.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
