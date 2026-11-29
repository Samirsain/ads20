"use client";

import { useEffect } from "react";

// Marks each .reveal element shown once it enters the viewport (plays once, never on scroll back).
// The hidden state lives in CSS under `.js` + prefers-reduced-motion: no-preference, so content is
// visible without JavaScript and for reduced-motion users.
export default function RevealObserver() {
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>(".reveal:not([data-shown])");
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => (el.dataset.shown = ""));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.shown = "";
          io.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return null;
}
