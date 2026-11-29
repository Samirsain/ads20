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
        {/* Moved up (owner request): the team is reachable after a short scroll on mobile */}
        <LeadershipTeam members={team} />
        <EarningCalculator />
        <SupportedSources />
        <Features />
        <PaymentsSection />

        {/* Closing conversion: one path per audience */}
        <section className="section border-t border-rule">
          <div className="container-x grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-0">
            <div className="reveal lg:pr-10">
              <h2 className="text-section text-ink">Start earning today.</h2>
              <p className="mt-4 max-w-[40ch] text-lead text-ink-2">Free publisher account with next-day settlement in IST.</p>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <Link href="/publisher/register" className="btn btn-primary btn-lg">
                  Sign up free
                </Link>
                <Link href="/publisher/login" className="btn btn-secondary btn-lg">
                  Login
                </Link>
              </div>
            </div>
            <Advertise />
          </div>
        </section>
      </main>

      <Footer />
      <RevealObserver />
    </div>
  );
}
