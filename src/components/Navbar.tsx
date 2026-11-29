"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import Logo from "@/components/Logo";
import { InstallAppButton } from "@/components/PwaManager";

const NAV = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#payments", label: "Daily payouts" },
  { href: "#advertise", label: "Advertisers" },
  { href: "#leadership", label: "Our team" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-[300] border-b border-rule bg-paper">
      <div className="container-x flex h-[var(--nav-height)] items-center justify-between gap-6">
        <Link href="/" className="shrink-0 rounded-btn" aria-label="Ads2Pub home">
          <Logo height={30} priority />
        </Link>

        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  className="rounded-btn px-3 py-2 text-sm font-medium text-ink-2 transition-colors duration-[var(--dur-hover)] hover:bg-paper-2 hover:text-ink"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <div className="hidden xl:block">
            <InstallAppButton compact />
          </div>
          <Link href="/publisher/login" className="btn btn-secondary btn-sm hidden sm:inline-flex">
            Login
          </Link>
          <Link href="/publisher/register" className="btn btn-primary btn-sm">
            Sign up free
          </Link>
          <button
            type="button"
            className="btn btn-secondary btn-sm px-2.5 lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen(!open)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav id="mobile-nav" aria-label="Mobile" className="border-t border-rule bg-paper lg:hidden">
          <ul className="container-x flex flex-col py-2">
            {NAV.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-12 items-center border-b border-rule text-base font-medium text-ink last:border-0"
                >
                  {item.label}
                </a>
              </li>
            ))}
            <li className="flex gap-3 py-4 sm:hidden">
              <Link href="/publisher/login" className="btn btn-secondary flex-1" onClick={() => setOpen(false)}>
                Login
              </Link>
              <InstallAppButton compact />
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
