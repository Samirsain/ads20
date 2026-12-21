import type { Metadata, Viewport } from "next";
import { Inter, Manrope } from "next/font/google";
import PwaManager from "@/components/PwaManager";
import TelegramButton from "@/components/TelegramButton";
import "./globals.css";

// Locked type system (design-upgread.md §7): Manrope for headings, Inter for everything else.
const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#006B4F",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Ads2Pub | Smart Traffic Monetization & Daily $15 Payouts",
  description:
    "Ads2Pub is a smart traffic monetization platform with next-day IST settlement and daily payouts starting at $15.",
  keywords: [
    "traffic monetization",
    "publisher network",
    "social media earnings",
    "daily payouts",
    "CPA network",
    "ads tracking",
  ],
  applicationName: "Ads2Pub",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Ads2Pub",
  },
  icons: {
    icon: [
      { url: "/brand/ads2pub-favicon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${inter.variable} h-full`}
      suppressHydrationWarning
    >
      <body className="min-h-full bg-paper text-ink antialiased font-sans" suppressHydrationWarning>
        {/* Marks the page as scripted before first paint: reveal motion only hides content when JS can show it again. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        {children}
        <TelegramButton />
        <PwaManager />
      </body>
    </html>
  );
}
