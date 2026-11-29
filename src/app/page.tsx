import React from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import EarningCalculator from "@/components/EarningCalculator";
import Features from "@/components/Features";
import HowItWorks from "@/components/HowItWorks";
import SupportedSources from "@/components/SupportedSources";
import PaymentsSection from "@/components/PaymentsSection";
import Advertise from "@/components/Advertise";
import LeadershipTeam from "@/components/LeadershipTeam";
import Footer from "@/components/Footer";
import RevealObserver from "@/components/RevealObserver";
import { getPublicLeadershipTeam } from "@/lib/team";

// Static page; admin saves call revalidatePath('/'), this is the fallback refresh.
export const revalidate = 3600;

export default async function Home() {
  const team = await getPublicLeadershipTeam();

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Navbar />

      <main className="flex-grow">
        <Hero />
        <HowItWorks />
        <EarningCalculator />
        <SupportedSources />
        <Features />
        <PaymentsSection />
        <Advertise />
        <LeadershipTeam members={team} />

        {/* Closing conversion */}
        <section className="section border-t border-rule">
          <div className="container-x flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="reveal max-w-[34ch]">
              <h2 className="text-section text-ink">Start earning today.</h2>
              <p className="mt-4 text-lead text-ink-2">Free account, next-day settlement, daily payouts from $15.</p>
            </div>
            <div className="reveal flex flex-col gap-3 sm:flex-row" style={{ "--i": 1 } as React.CSSProperties}>
              <Link href="/publisher/register" className="btn btn-primary btn-lg">
                Sign up free
              </Link>
              <Link href="/publisher/login" className="btn btn-secondary btn-lg">
                Login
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
