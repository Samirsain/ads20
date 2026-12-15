"use client";

import React from "react";
import Image from "next/image";
import { Landmark } from "lucide-react";
import Logo from "@/components/Logo";
import { InstallAppButton } from "@/components/PwaManager";

// Only the methods the platform actually takes (advertiser deposits + publisher/traffic payouts):
// UPI, INR bank transfer, USDT. See depositRequestSchema in src/lib/validators.ts and src/lib/payoutMethods.ts.
const BADGE =
  "flex h-[58px] items-center justify-center gap-2 rounded-[7px] border border-rule bg-paper px-2 sm:min-w-[88px] sm:px-3 transition duration-200 hover:border-rule-strong motion-safe:hover:-translate-y-0.5";

const COLUMNS = [
  {
    title: "Platform",
    links: [
      { href: "#how-it-works", label: "Onboarding process" },
      { href: "#features", label: "Platform features" },
      { href: "#calculator", label: "Earning calculator" },
      { href: "#payments", label: "Daily payouts" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "#leadership", label: "Leadership team" },
      { href: "#advertise", label: "Advertise with us" },
      { href: "#where", label: "Where we deliver" },
    ],
  },
  {
    title: "Get started",
    links: [
      { href: "/publisher/register", label: "Publisher sign up" },
      { href: "/publisher/login", label: "Publisher login" },
      { href: "/advertiser/register", label: "Advertiser sign up" },
      { href: "/advertiser/login", label: "Advertiser login" },
    ],
  },
  {
    title: "Compliance",
    links: [
      { href: "#", label: "Terms of Service" },
      { href: "#", label: "Anti-Fraud Guidelines" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="bg-paper text-ink">
      <div className="container-x pb-10">
        {/* TrafficStars-style split: brand card in emerald, links on a grey card */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="flex flex-col rounded-[20px] bg-accent p-8 text-accent-ink lg:col-span-4">
            <Logo variant="reverse" height={32} />
            <p className="mt-5 max-w-[42ch] text-sm leading-relaxed text-accent-soft">
              Ads2Pub is a high-performance smart traffic monetization system connecting social media networks to optimized campaigns. Next-day settlement with daily payouts ($15 minimum).
            </p>
            <a href="mailto:support@ads2pub.com" className="mt-6 text-sm font-semibold text-accent-ink underline-offset-4 hover:underline">
              support@ads2pub.com
            </a>
            <div className="mt-auto pt-6">
              <InstallAppButton compact />
            </div>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 rounded-[20px] bg-paper-2 p-8 sm:grid-cols-4 lg:col-span-8">
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <h2 className="font-body text-sm font-semibold tracking-normal text-ink">{col.title}</h2>
                <ul className="mt-4 space-y-3 text-sm">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      <a href={l.href} className="inline-block py-1 text-ink-2 underline-offset-4 transition-colors duration-[var(--dur-hover)] hover:text-accent hover:underline">
                        {l.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-8 flex flex-col gap-3 px-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold text-ink">Payouts &amp; deposits via</p>
          <ul aria-label="Payment methods" className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
            <li className={BADGE} title="UPI">
              <Image src="/brand/payments/upi.svg" alt="UPI" width={64} height={23} className="h-auto w-16" />
            </li>
            <li className={`${BADGE} flex-col gap-1 sm:flex-row sm:gap-2`} title="Bank transfer (INR)">
              <Landmark className="h-5 w-5 text-ink-2" aria-hidden />
              <span className="text-[11px] font-semibold text-ink sm:text-xs">Bank transfer</span>
            </li>
            <li className={BADGE} title="USDT">
              <Image src="/brand/payments/tether-usdt.svg" alt="" width={24} height={24} className="h-6 w-6" />
              <span className="text-xs font-semibold text-ink">USDT</span>
            </li>
          </ul>
        </div>

        <div className="mt-6 flex flex-col gap-3 border-t border-rule px-2 pt-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} Ads2Pub. All rights reserved. Built by{" "}
            <a href="https://zenviqdigital.in" target="_blank" rel="noopener noreferrer" className="font-medium text-ink hover:underline">
              Zenviq
            </a>
          </p>
          <p>Strict anti-fraud systems active. Instant bans for click bots or traffic automation.</p>
        </div>
      </div>
    </footer>
  );
}
