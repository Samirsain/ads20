"use client";

import React from "react";
import Logo from "@/components/Logo";
import { InstallAppButton } from "@/components/PwaManager";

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

        <div className="mt-8 flex flex-col gap-3 px-2 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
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
