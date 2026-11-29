import { ArrowRight, Mail } from "lucide-react";

const CHANNELS = ["Telegram", "WhatsApp", "Facebook", "Instagram", "YouTube", "X"];

// Contact-only advertiser journey (owner decision, 2026-11-29): no advertiser dashboard exists, so nothing here implies one.
export default function Advertise() {
  return (
    <section id="advertise" className="section border-t border-rule bg-paper-2">
      <div className="container-x grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="reveal lg:col-span-6">
          <h2 className="text-section text-ink">Advertise with Ads2Pub</h2>
          <p className="mt-5 max-w-[52ch] text-lead text-ink-2">
            Reach social audiences through our publisher network. Tell us about your campaign and we will reply by email.
          </p>
        </div>
        <div className="reveal lg:col-span-5 lg:col-start-8" style={{ "--i": 1 } as React.CSSProperties}>
          <p className="text-sm font-medium text-ink">Publisher channels</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {CHANNELS.map((c) => (
              <li key={c} className="rounded-chip border border-rule bg-paper px-3 py-1.5 text-sm text-ink">
                {c}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a href="mailto:support@ads2pub.com?subject=Advertising%20enquiry" className="btn btn-primary">
              <Mail className="h-4 w-4" aria-hidden />
              Contact our team
            </a>
            <a href="mailto:support@ads2pub.com" className="link-arrow">
              support@ads2pub.com
              <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
