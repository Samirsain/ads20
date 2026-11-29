"use client";

import React from "react";
import Link from "next/link";
import Logo from "@/components/Logo";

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
      { href: "mailto:support@ads2pub.com", label: "support@ads2pub.com" },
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
    <footer className="bg-charcoal text-on-dark">
      <div className="container-x pb-10 pt-16">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-4">
            <Logo variant="reverse" height={32} />
            <p className="mt-5 max-w-[42ch] text-sm leading-relaxed text-on-dark-2">
              Ads2Pub is a high-performance smart traffic monetization system connecting social media networks to optimized campaigns. Next-day settlement with daily payouts ($15 minimum).
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/publisher/register" className="btn btn-inverse btn-sm">
                Sign up free
              </Link>
              <Link href="/publisher/login" className="btn btn-sm border-rule-dark text-on-dark hover:bg-charcoal-2">
                Login
              </Link>
            </div>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7 lg:col-start-6">
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <h2 className="font-body text-sm font-semibold tracking-normal text-on-dark">{col.title}</h2>
                <ul className="mt-4 space-y-3 text-sm">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      <a href={l.href} className="inline-block py-1 text-on-dark-2 underline-offset-4 transition-colors duration-[var(--dur-hover)] hover:text-on-dark hover:underline">
                        {l.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-rule-dark pt-6 text-xs text-on-dark-2 sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} Ads2Pub. All rights reserved. Built by{" "}
            <a href="https://zenviqdigital.in" target="_blank" rel="noopener noreferrer" className="font-medium text-on-dark hover:underline">
              Zenviq
            </a>
          </p>
          <p>Strict anti-fraud systems active. Instant bans for click bots or traffic automation.</p>
        </div>
      </div>
    </footer>
  );
}
