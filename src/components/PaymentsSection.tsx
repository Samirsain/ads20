"use client";

import React from "react";
import { Check } from "lucide-react";

const SUPPORTED_METHODS = [
  { name: "USDT (TRC20)", details: "Instant transfer, low network fee" },
  { name: "Binance Pay", details: "Zero transaction fee, direct ID transfer" },
  { name: "PayPal", details: "Global payment support" },
  { name: "Bank Transfer", details: "Local bank withdrawal (India & Global)" },
  { name: "Wise", details: "Mid-market rate, low transfer fee" },
  { name: "Skrill", details: "Fast secure e-wallet integration" },
  { name: "Payoneer", details: "Direct local bank transfer route" },
];

// The first two owner items ("Daily Payments (12:00 PM to 2:00 PM IST)", "Low $15.00 Minimum Withdrawal
// Threshold") are dropped on record: the section head and schedule already state both.
const BENEFITS = [
  "Next-Day Settlement of Validated Earnings",
  "Transparent Reporting & Ledger Audit Logs",
  "Multiple Withdrawal Options (USDT TRC20/ERC20/BEP20)",
];

const SCHEDULE = [
  {
    title: "Today's valid traffic, eligible next day",
    body: "Aaj ka validated traffic IST day close par settle hota hai aur agle din withdrawal ke liye available ho jata hai.",
  },
  {
    title: "Daily payout window (12:00 PM to 2:00 PM IST)",
    body: "Minimum $15.00 balance hone par aap roz payout request kar sakte hain, jo 12 PM se 2 PM IST batch me process hota hai.",
  },
  {
    title: "Direct delivery",
    body: "Approved earnings foran aapke saved address (USDT wallet, PayPal or local bank) me deliver ho jaati hain.",
  },
];

export default function PaymentsSection() {
  return (
    <section id="payments" className="section bg-charcoal text-on-dark">
      <div className="container-x">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
          <p className="reveal eyebrow eyebrow-dark mb-3 lg:col-span-12">Payouts</p>
          <h2 className="reveal text-section text-on-dark lg:col-span-6">Daily payouts at $15 minimum</h2>
          <p className="reveal text-lead text-on-dark-2 lg:col-span-6 lg:pt-2" style={{ "--i": 1 } as React.CSSProperties}>
            Ads2Pub calculates today&apos;s valid traffic in IST and settles eligible earnings the next day for daily payout processing between 12:00 PM and 2:00 PM IST.
          </p>
        </div>

        {/* Payment schedule on the brand lane */}
        <div className="mt-14">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
            <h3 className="text-title font-semibold text-on-dark">Payment schedule</h3>
            <p className="text-sm text-on-dark-2">Every day, automatically processed</p>
          </div>
          {/* The hero's lane arriving: same 8px stroke, ending on the large payout square */}
          <ol className="relative mt-8 grid grid-cols-1 gap-8 md:grid-cols-3">
            {SCHEDULE.map((s, i) => {
              const last = i === SCHEDULE.length - 1;
              return (
                <li
                  key={s.title}
                  className={`reveal relative pl-10 md:pl-0 md:pt-12 ${last ? "" : "md:after:absolute md:after:left-0 md:after:top-[10px] md:after:h-2 md:after:w-[calc(100%+2rem)] md:after:bg-accent-soft md:after:content-['']"}`}
                  style={{ "--i": i } as React.CSSProperties}
                >
                  <span
                    aria-hidden
                    className={`absolute left-0 z-[1] rounded-[3px] bg-accent-soft ${last ? "-top-[3px] h-8 w-7" : "top-[5px] h-[18px] w-4"}`}
                  />
                  <h4 className="text-base font-semibold text-on-dark">{s.title}</h4>
                  <p className="mt-2 text-sm leading-relaxed text-on-dark-2">{s.body}</p>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="mt-16 grid grid-cols-1 gap-12 border-t border-rule-dark pt-12 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-4">
            <h3 className="text-title font-semibold text-on-dark">Key payout advantages</h3>
            <ul className="mt-5 space-y-3">
              {BENEFITS.map((benefit) => (
                <li key={benefit} className="flex items-start gap-3 text-sm text-on-dark-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent-soft" aria-hidden />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-7 lg:col-start-6">
            <h3 className="text-title font-semibold text-on-dark">Supported payment gateways</h3>
            <p className="mt-1 text-sm text-on-dark-2">Pick any method that fits your location. All methods are active.</p>
            <table className="mt-5 w-full border-collapse text-sm">
              <caption className="sr-only">Supported payment gateways, all active</caption>
              <thead>
                <tr className="border-b border-rule-dark text-left text-xs text-on-dark-2">
                  <th scope="col" className="py-2.5 pr-4 font-medium">Method</th>
                  <th scope="col" className="hidden py-2.5 font-medium sm:table-cell">Details</th>
                </tr>
              </thead>
              <tbody>
                {SUPPORTED_METHODS.map((method) => (
                  <tr key={method.name} className="border-b border-rule-dark">
                    <td className="py-3 pr-4">
                      <span className="font-medium text-on-dark">{method.name}</span>
                      <span className="mt-0.5 block text-xs text-on-dark-2 sm:hidden">{method.details}</span>
                    </td>
                    <td className="hidden py-3 text-on-dark-2 sm:table-cell">{method.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
