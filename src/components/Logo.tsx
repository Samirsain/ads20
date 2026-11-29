import Image from "next/image";

// Official lockups from Ads2Pub_SVG_Logo_Kit (public/brand). Primary on light grounds, reverse on charcoal.
// Kit rules: keep proportions, minimum 120px wide, no gradients or shadows.
const LOCKUPS = {
  primary: { src: "/brand/ads2pub-primary.svg", w: 326.523, h: 72 },
  reverse: { src: "/brand/ads2pub-reverse.svg", w: 326.523, h: 72 },
  symbol: { src: "/brand/ads2pub-symbol-emerald.svg", w: 72, h: 72 },
  "symbol-white": { src: "/brand/ads2pub-symbol-white.svg", w: 72, h: 72 },
} as const;

export default function Logo({
  variant = "primary",
  height = 32,
  className = "",
  priority = false,
}: {
  variant?: keyof typeof LOCKUPS;
  height?: number;
  className?: string;
  priority?: boolean;
}) {
  const l = LOCKUPS[variant];
  return (
    <Image
      src={l.src}
      alt="Ads2Pub"
      width={Math.round((l.w / l.h) * height)}
      height={height}
      priority={priority}
      unoptimized
      className={className}
    />
  );
}
