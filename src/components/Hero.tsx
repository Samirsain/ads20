"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";

// Three of the six approved sources, enough to show convergence without crowding the strip.
const SOURCES = [
  { name: "Telegram", logo: "/telegram-logo.png" },
  { name: "WhatsApp", logo: "/whatsapp-logo.png" },
  { name: "Instagram", logo: "/instagram-logo.png" },
];

// The real tracking-to-payout sequence (see INTEGRATION.md and the settlement rules).
const CHECKPOINTS = [
  { title: "Click recorded", detail: "Your link logs the visit" },
  { title: "Registration confirmed", detail: "Partner postback, counted once" },
  { title: "Settled", detail: "At IST day close" },
  { title: "Paid out", detail: "12:00 to 2:00 PM IST" },
];

const FIGURES = [
  { value: "12,480+", label: "Active publishers" },
  { value: "24.8M+", label: "Clicks tracked" },
  { value: "$2.4M+", label: "Total payouts paid" },
];

const delay = (i: number) => ({ "--i": i }) as React.CSSProperties;

// Lane geometry follows the logo symbol: a straight run, then an S-curve into the shared channel.
const LANES_H = [
  "M0,28 H40 C84,28 96,54 120,76 C136,90 146,100 168,100",
  "M0,100 H168",
  "M0,172 H40 C84,172 96,146 120,124 C136,110 146,100 168,100",
];
const LANES_V = [
  "M50,0 V12 C50,40 104,48 132,68 C144,77 150,84 150,96",
  "M150,0 V96",
  "M250,0 V12 C250,40 196,48 168,68 C156,77 150,84 150,96",
];

function SourceLogo({ logo }: { logo: string }) {
  return <Image src={logo} alt="" width={28} height={28} className="h-7 w-7 rounded-full border border-rule bg-paper object-contain" aria-hidden />;
}

function LinkChip() {
  return (
    <div className="rounded-card border-2 border-accent bg-paper px-4 py-3 shadow-card">
      <p className="text-xs text-ink-2">Your Ads2Pub link</p>
      <p className="mt-0.5 font-mono text-sm text-ink">ads2pub.com/t/your-code</p>
    </div>
  );
}

function Node({ i, last = false }: { i: number; last?: boolean }) {
  return (
    <span
      aria-hidden
      className={`node block rounded-[3px] border-2 border-accent bg-accent ${last ? "h-8 w-7" : "h-4 w-3.5"}`}
      style={delay(i)}
    />
  );
}

export default function Hero() {
  return (
    <>
      <section className="border-b border-rule">
        <div className="container-x pb-12 pt-10 lg:pb-16 lg:pt-14">
          <div className="grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-12 lg:items-end">
            <h1 className="hero-rise text-display text-ink lg:col-span-7 lg:max-w-[11ch]">
              Social traffic, paid out daily.
            </h1>
            <div className="hero-rise lg:col-span-5 lg:pb-2" style={delay(1)}>
              <p className="max-w-[46ch] text-lead text-ink-2">
                Ads2Pub ek smart traffic monetization platform hai jo publishers ko unke social traffic ke liye suitable campaigns se connect karta hai.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link href="/publisher/register" className="btn btn-primary btn-lg">
                  Start earning today
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    document.getElementById("calculator")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="btn btn-secondary btn-lg"
                >
                  Calculate potential earnings
                </button>
              </div>
            </div>
          </div>

          {/* Signature: the convergence strip. Sources merge into one tracking link, then one channel runs to payout. */}
          <figure className="mt-12 lg:mt-16" aria-labelledby="flow-caption">
            <figcaption id="flow-caption" className="sr-only">
              How a click becomes a payout: traffic from Telegram, WhatsApp and Instagram converges into your Ads2Pub tracking link. The click is recorded, the partner confirms the registration, earnings settle at IST day close, and the payout is made the next day between 12:00 and 2:00 PM IST.
            </figcaption>

            {/* Desktop and tablet */}
            <div className="hidden md:grid md:grid-cols-[148px_168px_auto_minmax(0,1fr)] md:items-center">
              <ul className="flex h-[200px] flex-col justify-between">
                {SOURCES.map((s) => (
                  <li key={s.name} className="flex h-14 items-center gap-3 text-sm font-medium text-ink">
                    <SourceLogo logo={s.logo} />
                    {s.name}
                  </li>
                ))}
              </ul>
              <svg viewBox="0 0 168 200" width="168" height="200" aria-hidden className="block">
                {LANES_H.map((d, i) => (
                  <path key={d} d={d} pathLength={1} className="lane" style={delay(i)} fill="none" stroke="var(--color-accent)" strokeWidth={8} strokeLinejoin="round" />
                ))}
              </svg>
              <LinkChip />
              <div className="relative h-[200px]">
                {/* The channel ends at the payout square (last column start + 24px padding + half the 28px node) */}
                <div className="absolute left-0 right-[calc(25%-38px)] top-[98px] h-1 bg-rule" />
                <div className="channel-fill absolute left-0 right-[calc(25%-38px)] top-[98px] h-1 bg-accent" />
                <div className="absolute inset-x-0 top-[44px] grid grid-cols-4">
                  <p className="col-span-2 border-t border-rule pl-6 pt-2 text-xs font-medium text-ink-2">Today</p>
                  <p className="col-span-2 border-t border-rule pl-6 pt-2 text-xs font-medium text-ink-2">Next day</p>
                </div>
                <ol className="absolute inset-x-0 top-[92px] grid grid-cols-4">
                  {CHECKPOINTS.map((c, i) => (
                    <li key={c.title} className="checkpoint pl-6" style={delay(i)}>
                      <div className={`flex items-center ${i === CHECKPOINTS.length - 1 ? "-mt-2" : ""}`}>
                        <Node i={i} last={i === CHECKPOINTS.length - 1} />
                      </div>
                      <p className="mt-4 text-sm font-semibold text-ink">{c.title}</p>
                      <p className="mt-0.5 text-sm text-ink-2">{c.detail}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            {/* Mobile: the same flow, vertical */}
            <div className="md:hidden">
              <ul className="grid grid-cols-3 text-center">
                {SOURCES.map((s) => (
                  <li key={s.name} className="flex flex-col items-center gap-2 text-sm font-medium text-ink">
                    <SourceLogo logo={s.logo} />
                    {s.name}
                  </li>
                ))}
              </ul>
              <svg viewBox="0 0 300 96" className="mt-2 block h-auto w-full" aria-hidden>
                {LANES_V.map((d, i) => (
                  <path key={d} d={d} pathLength={1} className="lane" style={delay(i)} fill="none" stroke="var(--color-accent)" strokeWidth={8} strokeLinejoin="round" />
                ))}
              </svg>
              <div className="mx-auto max-w-[280px]">
                <LinkChip />
              </div>
              <ol className="relative mx-auto max-w-[320px] pl-8 pt-6">
                <span aria-hidden className="absolute bottom-6 left-[13px] top-0 w-1 bg-rule" />
                <span aria-hidden className="channel-fill-y absolute bottom-6 left-[13px] top-0 w-1 bg-accent" />
                {CHECKPOINTS.map((c, i) => (
                  <li key={c.title} className="checkpoint relative pb-5 last:pb-0" style={delay(i)}>
                    <span className="absolute -left-[26px] top-1">
                      <Node i={i} />
                    </span>
                    <p className="text-sm font-semibold text-ink">
                      {c.title} <span className="font-normal text-ink-2">{i < 2 ? "(today)" : "(next day)"}</span>
                    </p>
                    <p className="text-sm text-ink-2">{c.detail}</p>
                  </li>
                ))}
              </ol>
            </div>
          </figure>
        </div>
      </section>

      {/* Owner-confirmed figures (PRODUCT.md, Evidence on Hand) */}
      <section aria-label="Ads2Pub at a glance" className="border-b border-rule bg-paper-2">
        <div className="container-x">
          <dl className="grid grid-cols-1 divide-y divide-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {FIGURES.map((f) => (
              <div key={f.label} className="flex flex-col py-6 sm:px-8 sm:first:pl-0">
                <dt className="order-2 mt-1 text-sm text-ink-2">{f.label}</dt>
                <dd className="order-1 font-display text-figure font-semibold tracking-tight text-ink num">{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </>
  );
}
