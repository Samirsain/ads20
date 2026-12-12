import React from "react";
import Link from "next/link";
import Image from "next/image";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import EarningCalculator from "@/components/EarningCalculator";
import Features from "@/components/Features";
import HowItWorks from "@/components/HowItWorks";
import SupportedSources from "@/components/SupportedSources";
import PaymentsSection from "@/components/PaymentsSection";
import ForWhom from "@/components/ForWhom";
import GlobeTraffic from "@/components/ui/globe-traffic";
import LeadershipTeam from "@/components/LeadershipTeam";
import Footer from "@/components/Footer";
import RevealObserver from "@/components/RevealObserver";
import { getPublicLeadershipTeam } from "@/lib/team";

const MOSAIC: { logo?: string; text?: string }[] = [
  { logo: "/telegram-logo.png" }, { text: "$15 minimum payout" }, { logo: "/whatsapp-logo.png" }, { text: "Next-day settlement" },
  { text: "Paid 12–2 PM IST" }, { logo: "/instagram-logo.png" }, { text: "CPM per valid visit" }, { logo: "/facebook-logo.png" },
  { logo: "/youtube-logo.png" }, { text: "Anti-fraud checks" }, { logo: "/x-logo.svg" }, { text: "Daily budgets" },
];

const ROTOR = ["Telegram", "WhatsApp", "Instagram", "Facebook", "YouTube", "X (Twitter)"];

// Static page; admin saves call revalidatePath('/'), this is the fallback refresh.
export const revalidate = 3600;

export default async function Home() {
  const team = await getPublicLeadershipTeam();

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Navbar />

      <main className="flex-grow">
        <Hero />
        <ForWhom />

        {/* "Where?" traffic explorer (TrafficStars layout). Simulated visual, not live data. */}
        <section id="where" className="section bg-paper-2">
          <div className="container-x">
            <div className="mx-auto max-w-[60ch] text-center">
              <p className="reveal eyebrow justify-center">Countries</p>
              <h2 className="reveal mt-3 text-section text-ink" style={{ "--i": 1 } as React.CSSProperties}>
                Social traffic from the countries your campaigns target
              </h2>
              <p className="reveal mt-5 text-lead text-ink-2" style={{ "--i": 2 } as React.CSSProperties}>
                Publishers share links where their audience already is. Advertisers pick the country and device, and pay only for valid visits.
              </p>
            </div>
            <GlobeTraffic className="mt-10" />
            <p className="mt-4 text-center text-xs text-muted">Illustration with simulated clicks. Drag the globe or pick a country.</p>
          </div>
        </section>
        <HowItWorks />
        {/* Moved up (owner request): the team is reachable after a short scroll on mobile */}
        <LeadershipTeam members={team} />
        <EarningCalculator />
        <SupportedSources />
        <Features />
        <PaymentsSection />

        {/* Closing conversion: one path per audience */}
        <section className="pb-6 pt-[var(--section-gap)]">
          <div className="container-x">
          <div className="reveal grid grid-cols-1 overflow-hidden rounded-[20px] bg-accent text-accent-ink lg:grid-cols-12">
          <div className="p-8 sm:p-12 lg:col-span-7">
            <p className="eyebrow eyebrow-dark">Get started for free</p>
            <h2 className="mt-4 max-w-[22ch] text-section text-accent-ink">
              Turn{" "}
              <span className="word-rotor !bg-accent-soft !text-charcoal" aria-hidden>
                <span className="word-rotor-track">
                  {[...ROTOR, ROTOR[0]].map((w, i) => (
                    <span key={i}>{w}</span>
                  ))}
                </span>
              </span>
              <span className="sr-only">{ROTOR.join(", ")}</span> traffic into daily payouts.
            </h2>
            <p className="mt-5 max-w-[48ch] text-lead text-accent-soft">
              Free publisher account with next-day settlement in IST. Advertisers launch reviewed CPM campaigns with a daily budget.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/publisher/register" className="btn btn-lg bg-paper text-accent hover:bg-accent-subtle">
                Sign up free
              </Link>
              <Link href="/advertiser/register" className="btn btn-lg border-accent-soft/50 text-accent-ink hover:bg-accent-hover">
                Advertise with us
              </Link>
            </div>
          </div>

          {/* Mosaic: approved sources and payout facts as tiles, tilted like the TrafficStars CTA card */}
          <div aria-hidden className="relative h-[240px] overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_35%)] lg:col-span-5 lg:h-auto">
            <ul className="absolute left-1/2 top-1/2 grid w-[480px] -translate-x-1/2 -translate-y-1/2 -rotate-12 grid-cols-4 gap-3">
              {MOSAIC.map((t, i) => (
                <li
                  key={i}
                  className={`flex aspect-square items-center justify-center rounded-[14px] p-3 text-center ${
                    t.logo ? "bg-paper shadow-pop" : i % 3 ? "bg-accent-hover" : "bg-accent-soft text-charcoal"
                  }`}
                >
                  {t.logo ? (
                    <Image src={t.logo} alt="" width={44} height={44} className="h-11 w-11 object-contain" />
                  ) : (
                    <span className="text-sm font-semibold leading-tight">{t.text}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
          </div>
          </div>
        </section>
      </main>

      <Footer />
      <RevealObserver />
    </div>
  );
}
