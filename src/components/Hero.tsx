"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import dynamic from "next/dynamic";
import type { GlobeConfig } from "@/components/ui/globe";

const World = dynamic(() => import("@/components/ui/globe").then((m) => m.World), { ssr: false });

// Aceternity globe in Ads2Pub colours (tokens.css): accent-subtle sphere, emerald land, arcs and atmosphere.
const GLOBE: GlobeConfig = {
  pointSize: 2,
  globeColor: "#CDE9D8",
  showAtmosphere: true,
  atmosphereColor: "#B6DDC7",
  atmosphereAltitude: 0.12,
  emissive: "#EAF4EE",
  emissiveIntensity: 0.55,
  shininess: 0.9,
  polygonColor: "rgba(0,107,79,0.6)",
  ambientLight: "#FFFFFF",
  directionalLeftLight: "#ffffff",
  directionalTopLight: "#ffffff",
  pointLight: "#ffffff",
  arcTime: 1000,
  arcLength: 0.9,
  rings: 1,
  maxRings: 3,
  initialPosition: { lat: 22.3193, lng: 78.9629 },
  autoRotate: true,
  autoRotateSpeed: 0.5,
};
const ARC_COLORS = ["#006B4F", "#2BB673", "#004532"];
const DELHI = [28.6139, 77.209];
const MUMBAI = [19.076, 72.8777];
// Clicks from around the world converge on India, where Ads2Pub settles in IST
const ORIGINS: [number, number, number][] = [
  [51.5072, -0.1276, 0.3], [25.2048, 55.2708, 0.1], [1.3521, 103.8198, 0.2], [6.5244, 3.3792, 0.4],
  [-23.5505, -46.6333, 0.7], [40.7128, -74.006, 0.7], [35.6762, 139.6503, 0.3], [-33.8688, 151.2093, 0.5],
  [-6.2088, 106.8456, 0.2], [-1.2921, 36.8219, 0.3], [23.8103, 90.4125, 0.1], [14.5995, 120.9842, 0.3],
  [52.52, 13.405, 0.3], [34.0522, -118.2437, 0.7], [30.0444, 31.2357, 0.2], [43.6532, -79.3832, 0.6],
];
const ARCS = ORIGINS.map(([lat, lng, alt], i) => {
  const [endLat, endLng] = i % 2 ? MUMBAI : DELHI;
  return { order: (i % 8) + 1, startLat: lat, startLng: lng, endLat, endLng, arcAlt: alt, color: ARC_COLORS[i % ARC_COLORS.length] };
});
import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import Image from "next/image";

// All six approved sources, for the marquee strip under the hero.
const ALL_SOURCES = [
  { name: "Telegram", logo: "/telegram-logo.png" },
  { name: "WhatsApp", logo: "/whatsapp-logo.png" },
  { name: "Instagram", logo: "/instagram-logo.png" },
  { name: "Facebook", logo: "/facebook-logo.png" },
  { name: "YouTube", logo: "/youtube-logo.png" },
  { name: "X (Twitter)", logo: "/x-logo.svg" },
];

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

function FlowStrip() {
  return (
    <figure aria-labelledby="flow-caption">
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
  );
}

// Advertiser panel: a sample campaign built from the real campaign fields (type, country, device, CPM, budgets, review).
const SAMPLE = { cpm: 1, daily: 50 };
const CAMPAIGN_TYPES = ["Website traffic", "App install", "Lead generation", "Brand awareness"];

function CampaignPreview() {
  const visits = Math.floor((SAMPLE.daily / SAMPLE.cpm) * 1000);
  return (
    <figure aria-label="Sample advertiser campaign" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="lg:col-span-7">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-ink">New campaign</p>
          <span className="badge badge-warning">In review</span>
        </div>
        <p className="mt-4 text-xs font-medium text-ink-2">Campaign type</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {CAMPAIGN_TYPES.map((t, i) => (
            <li key={t} className={`badge ${i === 0 ? "badge-brand" : ""}`}>{t}</li>
          ))}
        </ul>
        <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-card border border-rule bg-rule sm:grid-cols-4">
          {[
            ["Country", "India"],
            ["Device", "Android"],
            ["CPM", `$${SAMPLE.cpm.toFixed(2)}`],
            ["Daily budget", `$${SAMPLE.daily}`],
          ].map(([k, v]) => (
            <div key={k} className="bg-paper p-3">
              <dt className="text-xs text-ink-2">{k}</dt>
              <dd className="mt-1 text-sm font-semibold text-ink num">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex flex-col justify-between rounded-card bg-paper-2 p-5 lg:col-span-5">
        <div>
          <p className="text-xs font-medium text-ink-2">Estimated valid visits / day</p>
          <p className="mt-1 font-display text-figure font-semibold text-accent num">{visits.toLocaleString("en-US")}</p>
        </div>
        <ul className="mt-5 space-y-2 text-sm text-ink-2">
          {["Billed per 1,000 unique, targeted visits", "Reviewed by Ads2Pub before it runs", "Pause or change budget any time"].map((t) => (
            <li key={t} className="flex items-start gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
              {t}
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

const AUDIENCES = {
  publishers: {
    label: "Publishers",
    body: "Ads2Pub ek smart traffic monetization platform hai jo publishers ko unke social traffic ke liye suitable campaigns se connect karta hai.",
    primary: { href: "/publisher/register", label: "Start earning today" },
    secondary: { href: "#calculator", label: "Calculate potential earnings" },
    Panel: FlowStrip,
  },
  advertisers: {
    label: "Advertisers",
    body: "Launch CPM campaigns on real social traffic from Telegram, WhatsApp, Instagram and more. Target by country and device, set a daily budget, and pay only for valid visits.",
    primary: { href: "/advertiser/register", label: "Create advertiser account" },
    secondary: { href: "/advertiser/login", label: "Advertiser login" },
    Panel: CampaignPreview,
  },
} as const;
type Audience = keyof typeof AUDIENCES;
const KEYS = Object.keys(AUDIENCES) as Audience[];

export default function Hero() {
  const [tab, setTab] = useState<Audience>("publishers");
  const a = AUDIENCES[tab];
  const Panel = a.Panel;

  const root = useRef<HTMLElement>(null);

  // GSAP: the product panel tilts up in 3D as it scrolls in; the figures count up once.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-tilt]",
        { rotateX: 24, scale: 0.92, y: 40 },
        { rotateX: 0, scale: 1, y: 0, ease: "none", scrollTrigger: { trigger: "[data-tilt]", start: "top bottom", end: "top 35%", scrub: 0.6 } },
      );
      gsap.utils.toArray<HTMLElement>("[data-count]").forEach((dd) => {
        const [, pre, num, suf] = dd.dataset.count!.match(/^([^\d]*)([\d.,]+)(.*)$/) ?? [];
        if (!num) return;
        const target = parseFloat(num.replace(/,/g, ""));
        const decimals = num.includes(".") ? num.split(".")[1].length : 0;
        // Count only once the figure is on screen; until then the real value stays in the DOM
        ScrollTrigger.create({
          trigger: dd,
          start: "top 95%",
          once: true,
          onEnter: () => {
            const obj = { v: 0 };
            gsap.to(obj, {
              v: target,
              duration: 1.8,
              ease: "power3.out",
              onUpdate: () => {
                dd.textContent = pre + obj.v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suf;
              },
            });
          },
        });
      });
    }, root);
    return () => ctx.revert();
  }, []);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = KEYS[(KEYS.indexOf(tab) + (e.key === "ArrowRight" ? 1 : KEYS.length - 1)) % KEYS.length];
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  return (
    <section ref={root} className="overflow-hidden bg-[linear-gradient(180deg,var(--color-accent-subtle)_0%,var(--color-paper)_62%)] text-ink">
      <div className="container-x pb-14 pt-10 lg:pt-8">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="text-center lg:col-span-6 lg:text-left">
            <p className="hero-rise eyebrow justify-center lg:justify-start">Social Traffic Network</p>
            <h1 className="hero-rise mx-auto mt-4 max-w-[20ch] text-page text-ink lg:mx-0" style={delay(1)}>
              Connecting advertisers and publishers on social traffic
            </h1>

            <div className="hero-rise mt-7 inline-flex rounded-[8px] border border-rule bg-paper p-1 shadow-card" role="tablist" aria-label="Choose your side" onKeyDown={onKey} style={delay(2)}>
              {KEYS.map((k) => {
                const on = k === tab;
                return (
                  <button
                    key={k}
                    id={`tab-${k}`}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    aria-controls="hero-panel"
                    tabIndex={on ? 0 : -1}
                    onClick={() => setTab(k)}
                    className={`min-h-10 rounded-btn px-5 text-sm font-semibold transition-colors duration-[var(--dur-hover)] ${
                      on ? "bg-accent text-accent-ink" : "text-ink-2 hover:text-ink"
                    }`}
                  >
                    {AUDIENCES[k].label}
                  </button>
                );
              })}
            </div>

            <p className="mx-auto mt-6 max-w-[52ch] text-lead text-ink-2 lg:mx-0">{a.body}</p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
              <Link href={a.primary.href} className="btn btn-primary btn-lg">
                {a.primary.label}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href={a.secondary.href} className="btn btn-secondary btn-lg">
                {a.secondary.label}
              </Link>
            </div>
          </div>

          {/* Three.js globe (Aceternity): clicks from around the world converge on India */}
          <div aria-hidden className="relative mx-auto -my-6 h-[380px] w-full max-w-[760px] sm:h-[520px] lg:col-span-6 lg:-my-6 lg:h-[560px]">
            <World data={ARCS} globeConfig={GLOBE} />
          </div>
        </div>

        <div id="hero-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-6 [perspective:1400px]">
          {/* Product panel: remounts on tab change so the publisher flow replays */}
          <div data-tilt className="origin-bottom [transform-style:preserve-3d]">
          <div key={tab} className="hero-rise rounded-card bg-paper p-5 text-left text-ink shadow-pop sm:p-8">
            <Panel />
          </div>
          </div>
        </div>
      </div>

      {/* Owner-confirmed figures (PRODUCT.md, Evidence on Hand) */}
      <div className="border-t border-rule">
        <div className="container-x">
          <dl className="grid grid-cols-1 divide-y divide-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {FIGURES.map((f) => (
              <div key={f.label} className="flex flex-col py-6 text-center sm:px-8">
                <dt className="order-2 mt-1 text-sm text-ink-2">{f.label}</dt>
                <dd data-count={f.value} className="order-1 font-display text-figure font-semibold tracking-tight text-ink num">{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Approved sources, scrolling like a partner strip */}
      <div className="overflow-hidden border-t border-rule py-5" aria-label="Approved traffic sources">
        <ul className="marquee-track flex w-max gap-12">
          {[...ALL_SOURCES, ...ALL_SOURCES].map((s, i) => (
            <li key={i} aria-hidden={i >= ALL_SOURCES.length} className="flex shrink-0 items-center gap-3 text-sm font-medium text-ink">
              <Image src={s.logo} alt="" width={28} height={28} className="h-7 w-7 rounded-full border border-rule bg-paper object-contain" />
              {s.name}
              <span className="text-xs text-muted">Approved source</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
