import React from "react";
import Link from "next/link";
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
              <p className="reveal eyebrow justify-center">Where?</p>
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
        <section className="section bg-charcoal text-on-dark">
          <div className="container-x text-center">
            <p className="reveal eyebrow eyebrow-dark justify-center">Get started for free</p>
            <h2 className="reveal mx-auto mt-4 max-w-[22ch] text-section text-on-dark" style={{ "--i": 1 } as React.CSSProperties}>
              Turn{" "}
              <span className="word-rotor" aria-hidden>
                <span className="word-rotor-track">
                  {[...ROTOR, ROTOR[0]].map((w, i) => (
                    <span key={i}>{w}</span>
                  ))}
                </span>
              </span>
              <span className="sr-only">{ROTOR.join(", ")}</span> traffic into daily payouts.
            </h2>
            <p className="reveal mx-auto mt-5 max-w-[48ch] text-lead text-on-dark-2" style={{ "--i": 2 } as React.CSSProperties}>
              Free publisher account with next-day settlement in IST. Advertisers launch reviewed CPM campaigns with a daily budget.
            </p>
            <div className="reveal mt-8 flex flex-col justify-center gap-3 sm:flex-row" style={{ "--i": 3 } as React.CSSProperties}>
              <Link href="/publisher/register" className="btn btn-inverse btn-lg">
                Sign up free
              </Link>
              <Link href="/advertiser/register" className="btn btn-lg border-rule-dark text-on-dark hover:bg-charcoal-2">
                Advertise with us
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
      <RevealObserver />
    </div>
  );
}
