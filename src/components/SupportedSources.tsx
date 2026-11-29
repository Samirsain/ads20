"use client";

import React from "react";
import Image from "next/image";
import { CheckCircle } from "lucide-react";

const TRAFFIC_SOURCES = [
  { name: "Facebook", iconPath: "/facebook-logo.png", desc: "Pages, Groups, and Messenger recommendations", status: "Approved" },
  { name: "Instagram", iconPath: "/instagram-logo.png", desc: "Bio links, Stories stickers, and DM outreach", status: "Approved" },
  { name: "Telegram", iconPath: "/telegram-logo.png", desc: "Channels feeds, Groups pins, and custom bot broadcasts", status: "Approved" },
  { name: "WhatsApp", iconPath: "/whatsapp-logo.png", desc: "Status views, broadcast lists, and community chats", status: "Approved" },
  { name: "YouTube", iconPath: "/youtube-logo.png", desc: "Shorts descriptions, pinned comments, and community tab", status: "Approved" },
  { name: "X (Twitter)", iconPath: "/twitter-logo.png", desc: "Profile link, tweet replies, and Direct Messages", status: "Approved" },
];

export default function SupportedSources() {
  return (
    <section id="sources" className="section">
      <div className="container-x grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-4">
          <h2 className="reveal text-section text-ink">Where can you share links?</h2>
          <p className="reveal mt-5 text-lead text-ink-2" style={{ "--i": 1 } as React.CSSProperties}>
            Social traffic ko monetization campaigns se connect karein. Hum standard and custom social channels support karte hain.
          </p>
          <p className="reveal mt-6 text-sm text-ink-2" style={{ "--i": 2 } as React.CSSProperties}>
            Standard tracking link clicks route instant.
          </p>
        </div>

        <div className="lg:col-span-8">
          <ul className="grid grid-cols-1 border-t border-rule sm:grid-cols-2 sm:gap-x-10">
            {TRAFFIC_SOURCES.map((source, index) => (
              <li
                key={source.name}
                className="reveal flex items-start gap-4 border-b border-rule py-6"
                style={{ "--i": index % 2 } as React.CSSProperties}
              >
                <Image src={source.iconPath} alt={`${source.name} logo`} width={32} height={32} className="h-8 w-8 shrink-0 rounded-full border border-rule bg-paper object-contain" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-title font-semibold text-ink">{source.name}</h3>
                    <span className="badge badge-success">
                      <CheckCircle className="h-3.5 w-3.5" aria-hidden />
                      {source.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{source.desc}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="reveal mt-8 flex flex-col gap-4 rounded-card border border-rule p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-ink">Have other traffic channels?</h3>
              <p className="mt-1 text-sm text-ink-2">
                Blogs, forums, email lists ya media buying networks ko add karne ke liye support ticket generate karein.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                document.getElementById("calculator")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="btn btn-secondary shrink-0"
            >
              Review traffic terms
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
