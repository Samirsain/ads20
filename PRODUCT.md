# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Publishers** (primary): people who own social audiences (Telegram channels and groups, WhatsApp groups and status, Facebook pages, Instagram, YouTube, X). They sign up at `/publisher/register`, create tracking links, share them, and withdraw earnings. Their job: turn audience traffic into a dependable daily payout without technical setup.
- **Traffic providers**: a separate account type (`/traffic/register`, "Join as a traffic provider and earn") with its own links, earnings, and withdrawals. Not linked from the public site today.
- **Admins**: the Ads2Pub team. They manage links, publishers, traffic users, conversions, settlement and payout batches, withdrawals, reports, global settings, and leadership profiles.
- **Advertisers** (since 2026-12-08, replacing the 2026-11-29 contact-only decision): register at `/advertiser/register`, add funds (manual payment, credited only after admin verification; no gateway yet), and create campaigns that run only after admin approval. Publishers promote active campaigns from their links; each valid, unique, targeted visit charges the advertiser CPM/1000 and credits the publisher an admin-set revenue share (default 70%) through normal next-day settlement. No email is sent yet: no verification email, and admins reset advertiser passwords.
- **Leaderboard**: daily / weekly / monthly publisher ranking by verified earnings; admin-configured Rank 1 rewards (monthly $100 by default from December 2026) are credited to the winner's wallet through the ledger.

## Product Purpose

Ads2Pub is a traffic monetization platform. Publishers send social traffic through Ads2Pub tracking links; visitors are redirected to the partner offer (currently PaisaWin registration); the partner reports each completed registration by server-to-server postback; Ads2Pub credits the publisher, settles earnings next day in IST, and pays out daily. Success means publishers trust the numbers and get paid on schedule.

## Positioning

Next-day IST settlement with a daily payout window (12:00 to 14:00 IST) and a $15 minimum withdrawal, backed by an append-only ledger and per-conversion audit trail. Built for social-first publishers in India rather than website owners with ad slots.

## Operating Context

- Tracking flow: `/t/<code>` (publisher) and `/send/<code>` (traffic) record the click and redirect to the partner landing URL with `ref` and `click_id`. See INTEGRATION.md.
- Conversions are visible only in the Admin panel; publishers never see per-conversion details.
- Settlement: today's validated traffic (IST) settles the next calendar day; the payout batch runs 12:00 to 14:00 IST.
- Public copy mixes English and Hinglish (Hindi in Latin script). This is the established voice for the Indian audience.
- Deployed on Vercel (sin1); PostgreSQL via Prisma; installable as a PWA.

## Capabilities and Constraints

- Next.js 16 App Router, React 19, Tailwind CSS v4, Framer Motion, lucide-react. No framework migration, no static export.
- Rewards are admin-configured: publisher conversion $0.05 and traffic conversion $3.00 by default (Admin > Settings).
- Withdrawals in code: USDT on TRC20, ERC20, or BEP20; statuses PENDING > APPROVED > PROCESSING > PAID / REJECTED / UNCERTAIN.
- The public site lists additional payout methods (Binance Pay, PayPal, Bank Transfer, Wise, Skrill, Payoneer). The owner confirmed (2026-11-29) these stay listed.
- Leadership profiles live in `GlobalConfig` key `leadership_team`, edited at `/admin/team`.
- Must not change: APIs, Prisma schema, auth and middleware, roles, settlement and ledger math, withdrawal flow, postback handling, environment variables.

## Brand Commitments

- Name: Ads2Pub. Official identity: `Ads2Pub_SVG_Logo_Kit/` (supplied by the owner, 2026-11-29). Concept "traffic convergence": three incoming traffic lanes converge into an output channel; the separated square is the ad placement. Primary lockup on white/off-white, reverse on charcoal; minimum horizontal logo width 120px; clear space of one lane thickness; never stretch, add gradients, or add shadows. The kit README notes it is not yet trademark-cleared.
- The owner's redesign brief (`design-upgread.md`) is binding: Premium Enterprise AdTech; personality established, professional, trustworthy, confident, financially reliable, performance-driven, international, sophisticated, transparent.
- Never present Ads2Pub as get-rich-quick. Never claim to be the largest advertising company.
- Visual constraints the owner pinned are recorded in DESIGN.md.

## Evidence on Hand

- Hero figures "12,480+ active publishers", "24.8M+ clicks tracked", "$2.4M+ total payouts paid": confirmed real by the owner (2026-11-29). Keep them; do not inflate or add new ones.
- Earnings calculator ranges ($50 to $1,500 per signup, $350 default): the owner confirmed (2026-11-29) they stay.
- Leadership: Mayank Vasita (Founder & Main Owner, 24), Koshal Vasita (Co-Founder, 22), Ritik Soni (Co-Founder, 22). Real photos, experience, and bios come from the owner; none may be invented.
- Traffic-source platform logos in `public/*-logo.png`.
- No customer logos, testimonials, case studies, or press exist. Do not fabricate any.

## Product Principles

1. **Numbers are the product.** Earnings, balances, and statuses must be exact and legible, never decorative or animated for effect.
2. **Say only what the system does.** Every public claim maps to a real capability or an owner-confirmed fact.
3. **Payday is the promise.** Settlement timing, minimums, and payout windows are stated plainly wherever money is discussed.
4. **One path per role.** Publishers, traffic providers, advertisers, and admins each get a clear, separate journey.

## Accessibility & Inclusion

Target WCAG 2.2 AA (owner's brief). Most publishers use mid-range Android phones on mobile data: mobile-first layouts, touch targets of at least 44px, reduced-motion support.
