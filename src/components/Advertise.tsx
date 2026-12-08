import Link from "next/link";
import { Mail, Megaphone } from "lucide-react";

export default function Advertise() {
  return (
    <div id="advertise" className="reveal scroll-mt-24 border-t border-rule pt-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0" style={{ "--i": 1 } as React.CSSProperties}>
      <h2 className="text-subhead font-bold text-ink">Advertise with Ads2Pub</h2>
      <p className="mt-3 max-w-[48ch] text-base leading-relaxed text-ink-2">
        Create an advertiser account to launch campaigns with daily budgets across Telegram, WhatsApp, Facebook, Instagram, YouTube and X (Twitter).
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link href="/advertiser/register" className="btn btn-primary btn-lg">
          <Megaphone className="h-4 w-4" aria-hidden />
          Create advertiser account
        </Link>
        <Link href="/advertiser/login" className="btn btn-secondary btn-lg">
          Advertiser login
        </Link>
        <a href="mailto:support@ads2pub.com?subject=Advertising%20enquiry" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent underline underline-offset-4 hover:text-accent-hover px-1">
          <Mail className="h-4 w-4" aria-hidden />
          support@ads2pub.com
        </a>
      </div>
    </div>
  );
}
