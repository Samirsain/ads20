"use client";

import React, { useState } from "react";
import { UserPlus, Link2, Share2, Activity, Wallet, ArrowRight, Lightbulb } from "lucide-react";

const STEPS = [
  {
    icon: UserPlus,
    title: "Account Register Karein",
    description: "Ads2Pub par free account register karein. Kisi approval delay ke bina, registration hote hi aapka dashboard access ready ho jata hai.",
    tip: "Sign up ke baad billing settings me jaakar USDT or Bank methods verify karayein.",
  },
  {
    icon: Link2,
    title: "Apni Tracking Link Create Karein",
    description: "Smart Link Creator ka use karke link generate karein. Ye dynamic URLs automatically smart campaigns ke sath integrate ho jati hain.",
    tip: "Har traffic source ke liye separate links banayein taaki accurate analytics filter ho sake.",
  },
  {
    icon: Share2,
    title: "Traffic Send Karein",
    description: "Apne approved traffic sources jaise Facebook, Instagram, Telegram, WhatsApp, YouTube, X (Twitter) se users ko links par redirect karein.",
    tip: "Aap ek saath multiple links active rakh sakte hain. Groups and channel feed ke pin section me links embed karein.",
  },
  {
    icon: Activity,
    title: "Automatic Tracking System",
    description: "Hamara platform real-time me clicks, unique visitors, conversions aur earnings ko trace karta hai bina kisi latency ke.",
    tip: "Conversion notification details seedhe dashboard and user panel me realtime refresh kiye jate hain.",
  },
  {
    icon: Wallet,
    title: "Wallet Credit & Payouts",
    description: "Validated earnings next calendar day (IST) wallet balance me settle ho jaate hain jise $15.00 minimum par daily 12 se 2 PM IST payout window me withdraw kar sakte hain.",
    tip: "Available and pending wallet components real-time update hote hain, ensuring transparent audit report.",
  },
];

export default function HowItWorks() {
  const [activeStep, setActiveStep] = useState(0);
  const step = STEPS[activeStep];
  const Icon = step.icon;

  return (
    <section id="how-it-works" className="section">
      <div className="container-x grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-5">
          <h2 className="reveal text-section text-ink">Kaise kaam karta hai? Simple 5-step process.</h2>
          <p className="reveal mt-5 max-w-[48ch] text-lead text-ink-2" style={{ "--i": 1 } as React.CSSProperties}>
            Apne network se passive income generate karna shuru karein. Hamara automated platform har ek step ko simplify karta hai.
          </p>

          {/* The steps sit on one lane, like the logo's channel */}
          <ol className="relative mt-10 border-l-4 border-rule" aria-label="Steps">
            {STEPS.map((s, idx) => {
              const isActive = activeStep === idx;
              return (
                <li key={s.title} className="relative">
                  <span
                    aria-hidden
                    className={`absolute -left-[10px] top-[18px] h-4 w-4 rounded-[3px] border-2 transition-colors duration-[var(--dur-hover)] ${
                      isActive ? "border-accent bg-accent" : "border-rule-strong bg-paper"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    aria-current={isActive ? "step" : undefined}
                    className={`flex w-full items-baseline gap-3 rounded-btn py-3 pl-7 pr-3 text-left transition-colors duration-[var(--dur-hover)] ${
                      isActive ? "text-ink" : "text-ink-2 hover:bg-paper-2 hover:text-ink"
                    }`}
                  >
                    <span className="text-sm text-muted num">Step {idx + 1}</span>
                    <span className={`text-base ${isActive ? "font-semibold" : "font-medium"}`}>{s.title}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="lg:col-span-6 lg:col-start-7 lg:self-end">
          <div className="card flex h-full flex-col p-6 sm:p-8" aria-live="polite">
            <p className="flex items-center gap-2 text-sm font-medium text-accent">
              <Icon className="h-4 w-4" aria-hidden />
              Step {activeStep + 1} of {STEPS.length}
            </p>
            <h3 className="mt-3 text-subhead font-semibold text-ink">{step.title}</h3>
            <p className="mt-4 text-base leading-relaxed text-ink-2">{step.description}</p>

            <div className="mb-8 mt-6 border-t border-rule pt-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Lightbulb className="h-4 w-4 text-accent" aria-hidden />
                Publisher tip
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{step.tip}</p>
            </div>

            <div className="mt-auto flex justify-end border-t border-rule pt-5">
              <button
                type="button"
                onClick={() => setActiveStep((prev) => (prev + 1) % STEPS.length)}
                className="link-arrow py-2.5 text-sm"
              >
                Next step
                <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
