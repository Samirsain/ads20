import { Mail } from "lucide-react";

// Advertiser half of the closing section. Contact-only by owner decision (2026-11-29):
// no advertiser dashboard exists, so nothing here implies one.
export default function Advertise() {
  return (
    <div id="advertise" className="reveal scroll-mt-24 border-t border-rule pt-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0" style={{ "--i": 1 } as React.CSSProperties}>
      <h2 className="text-subhead font-bold text-ink">Advertise with Ads2Pub</h2>
      <p className="mt-3 max-w-[48ch] text-base leading-relaxed text-ink-2">
        Reach social audiences through our publisher network on Telegram, WhatsApp, Facebook, Instagram, YouTube and X (Twitter). Tell us about your campaign and we will reply by email.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
        <a href="mailto:support@ads2pub.com?subject=Advertising%20enquiry" className="btn btn-secondary btn-lg">
          <Mail className="h-4 w-4" aria-hidden />
          Contact our team
        </a>
        <a href="mailto:support@ads2pub.com" className="text-sm font-medium text-accent underline underline-offset-4 hover:text-accent-hover">
          support@ads2pub.com
        </a>
      </div>
    </div>
  );
}
