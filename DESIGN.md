---
name: Ads2Pub
description: Premium enterprise adtech for social-first publishers. Corporate Emerald, Charcoal and White; Manrope over Inter; every click drawn as a lane that converges into a payout.
colors:
  accent: "#006B4F"
  accent-hover: "#00543E"
  accent-pressed: "#004532"
  accent-ink: "#FFFFFF"
  accent-soft: "#CDE9D8"
  accent-soft-hover: "#B6DDC7"
  accent-subtle: "#EAF4EE"
  charcoal: "#101C19"
  charcoal-2: "#1B2924"
  on-dark: "#FFFFFF"
  on-dark-2: "#A9B8B1"
  rule-dark: "#2C3B36"
  paper: "#FFFFFF"
  paper-2: "#F6F7F4"
  paper-3: "#EEF1EC"
  ink: "#17211D"
  ink-2: "#5D6762"
  muted: "#68736D"
  rule: "#DFE5E1"
  rule-strong: "#C5CEC9"
  focus: "#006B4F"
  scrim: "rgb(16 28 25 / 0.6)"
  success: "#16803D"
  success-subtle: "#EEF7F1"
  warning: "#B45309"
  warning-subtle: "#FCF0E2"
  error: "#B42318"
  error-hover: "#912018"
  error-subtle: "#FBEAE8"
  info: "#2563EB"
  info-subtle: "#EEF3FE"
typography:
  display:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.5rem, 3.6vw + 1.25rem, 4.5rem)"
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-0.022em"
  page:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 2.4vw + 1.25rem, 3.5rem)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.022em"
  headline:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.875rem, 1.5vw + 1.25rem, 2.75rem)"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.022em"
  subhead:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.375rem, 0.6vw + 1.1rem, 1.75rem)"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.022em"
  title:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.125rem, 0.25vw + 1.05rem, 1.25rem)"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.022em"
  figure:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.75rem, 0.9vw + 1.4rem, 2.25rem)"
    fontWeight: 600
    lineHeight: 1.1
    fontFeature: "tnum"
  lead:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  button:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1
  label:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.3
  code:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
rounded:
  node: "3px"
  chip: "4px"
  btn: "6px"
  field: "6px"
  card: "10px"
spacing:
  half: "4px"
  "1": "8px"
  "1-5": "12px"
  "2": "16px"
  "3": "24px"
  "4": "32px"
  "5": "40px"
  "6": "48px"
  "8": "64px"
  "10": "80px"
  "12": "96px"
  "14": "112px"
  gutter: "32px"
  section-gap: "112px"
  nav-height: "72px"
  container: "1344px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.btn}"
    padding: "0 20px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-primary-active:
    backgroundColor: "{colors.accent-pressed}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.btn}"
    padding: "0 20px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.paper-2}"
  button-inverse:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.charcoal}"
    typography: "{typography.button}"
    rounded: "{rounded.btn}"
    padding: "0 20px"
    height: "44px"
  button-inverse-hover:
    backgroundColor: "{colors.accent-soft-hover}"
  button-danger:
    backgroundColor: "{colors.error}"
    textColor: "{colors.on-dark}"
    typography: "{typography.button}"
    rounded: "{rounded.btn}"
    padding: "0 20px"
    height: "44px"
  button-danger-hover:
    backgroundColor: "{colors.error-hover}"
  button-lg:
    height: "48px"
    padding: "0 24px"
  button-sm:
    height: "36px"
    padding: "0 12px"
  field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "12px 16px"
    height: "44px"
  field-disabled:
    backgroundColor: "{colors.paper-2}"
    textColor: "{colors.muted}"
  card:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.card}"
  badge:
    backgroundColor: "{colors.paper-2}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.chip}"
    padding: "0 8px"
    height: "24px"
  badge-brand:
    backgroundColor: "{colors.accent-subtle}"
    textColor: "{colors.accent}"
  badge-success:
    backgroundColor: "{colors.success-subtle}"
    textColor: "{colors.success}"
  badge-warning:
    backgroundColor: "{colors.warning-subtle}"
    textColor: "{colors.warning}"
  badge-error:
    backgroundColor: "{colors.error-subtle}"
    textColor: "{colors.error}"
  badge-info:
    backgroundColor: "{colors.info-subtle}"
    textColor: "{colors.info}"
  table-head:
    backgroundColor: "{colors.paper-2}"
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    padding: "12px 16px"
  nav-bar:
    backgroundColor: "{colors.paper}"
    height: "72px"
  nav-link:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.btn}"
    padding: "8px 12px"
  nav-link-hover:
    backgroundColor: "{colors.paper-2}"
    textColor: "{colors.ink}"
  link-chip:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "12px 16px"
  band-charcoal:
    backgroundColor: "{colors.charcoal}"
    textColor: "{colors.on-dark}"
---

# Design System: Ads2Pub

## Overview

**Creative North Star: "The Settlement Ledger"**

Ads2Pub reads like a well-run payments desk, not a growth-hack landing page. The ground is white and off-white paper, the type is a firm geometric sans set tight, and Corporate Emerald appears only where something can be done or where money moves. The one ornament is the logo kit's own geometry: thick emerald lanes that run straight, bend in an S-curve and converge into a single channel. On the homepage those lanes are the actual click-to-payout mechanism (sources, tracking link, click recorded, registration confirmed, settled, paid out), so the brand mark and the product explanation are the same drawing.

Density is calm on public pages (112px section gaps, 12-column asymmetric splits, a 1344px container) and tighter on the Operate screens (admin, publisher and traffic dashboards), which use the same colours, radii, borders and components with Tailwind's default small text sizes. Depth comes from 1px hairlines and tonal steps between paper, paper-2 and paper-3, plus one charcoal band for the payout schedule and a charcoal footer. Motion is purposeful and plays once: lanes draw in, the channel fills, checkpoint nodes light in sequence, sections rise 16px on reveal, and everything becomes static under reduced motion.

Rejected by the owner brief: purple or indigo SaaS palettes, gradients of any kind (including gradient text), glassmorphism, glowing buttons, floating blobs, excessive pills, bento grids, cards inside cards, coloured icon tiles above headings, excessive eyebrow labels, fake logos, testimonials or statistics.

**Key Characteristics:**
- White-dominant (about 70% white, 20% neutral surfaces, 10% emerald) with emerald reserved for actions, active states and the brand lanes.
- Manrope 700 headings with -0.022em tracking over Inter body; tabular numerals for every money figure.
- 6px buttons and fields, 10px cards, 4px chips, 3px lane nodes; 1px #DFE5E1 hairlines everywhere.
- Flat at rest; two shadows total, both near-invisible or reserved for floating layers.
- The convergence lane (8px emerald stroke, S-curve, square nodes) is the single signature motif.
- One charcoal band per page for the highest-stakes content (payouts), plus the charcoal footer.

## Colors

A restrained emerald-on-paper palette with one deep charcoal for weight; every colour has a job and semantic tints keep their text at 4.5:1 or better.

### Primary
- **Corporate Emerald** (accent): primary buttons, links, focus rings, active nav, the hero lanes, the channel fill and the checkpoint nodes. Hover deepens to **Emerald Hover** (accent-hover) and press to **Emerald Pressed** (accent-pressed). Text on emerald is pure white (accent-ink).
- **Pale Emerald** (accent-soft): the emerald voice on charcoal. Payout-schedule lane and nodes, check icons and the inverse button on the charcoal band, and text selection. Hover steps to accent-soft-hover.
- **Emerald Wash** (accent-subtle): brand badges (including the Founder badge), the 3px focus halo around fields, tinted selected rows.

### Secondary
- **Ledger Charcoal** (charcoal): the payout band and the footer; nowhere else on public pages. Panels on charcoal use **Charcoal Panel** (charcoal-2); hairlines on charcoal use rule-dark. Text on charcoal is white (on-dark) with **Sage Grey** (on-dark-2, 8.4:1) for secondary copy.

### Neutral
- **Paper** (paper): page background and card surface.
- **Off-White Paper** (paper-2): the figures row, table headers, secondary backgrounds, secondary-button and nav-link hover.
- **Pressed Paper** (paper-3): pressed neutral state and skeleton loaders.
- **Forest Ink** (ink): primary text. **Slate Ink** (ink-2): secondary text and ledes. **Muted Sage** (muted): placeholders and disabled text, 4.5:1 on paper and paper-2.
- **Hairline** (rule): every 1px border and divider. **Strong Hairline** (rule-strong): hovered borders.
- **Scrim** (scrim): the dialog backdrop, a 60% charcoal veil.

### Semantic
- **Success** green, **Warning** amber, **Error** red (with error-hover for the danger button) and **Info** blue, each paired with a pale tinted ground (`*-subtle`) for badges and notices. Info blue appears only as a status colour, never as a brand or decorative colour.

### Named Rules
**The Ten Percent Rule.** Emerald covers roughly a tenth of any public screen. It marks what can be pressed, what is active, and the lanes; it never fills a decorative panel or tints a headline word.

**The One Charcoal Band Rule.** A public page gets at most one charcoal band in its body (the payout schedule on the homepage) plus the charcoal footer. Charcoal means "this is about your money" or "you have reached the end".

**The Flat Colour Rule.** No gradients anywhere: not on buttons, text, backgrounds or the logo. The logo kit forbids them and the brief bans them.

## Typography

**Display Font:** Manrope (with ui-sans-serif, system-ui)
**Body Font:** Inter (with ui-sans-serif, system-ui)
**Code Font:** the platform monospace stack (ui-monospace, SFMono-Regular, Menlo, Consolas), for literal codes only

**Character:** Manrope's open geometric forms, set bold and tight, give headings an engineered confidence; Inter carries every form, table and paragraph with neutral legibility. Hinglish copy sits comfortably in both.

### Hierarchy
- **Display** (Manrope 700, 40 to 72px fluid, 1.04): the homepage hero headline only, capped near 11ch.
- **Page** (Manrope 700, 36 to 56px fluid, 1.08): top heading of secondary public pages.
- **Headline / Section** (Manrope 700, 30 to 44px fluid, 1.12): section headings on public pages.
- **Subhead** (Manrope 600, 22 to 28px fluid, 1.25): sub-section headings.
- **Title** (Manrope 600, 18 to 20px fluid, 1.3): card headings and block titles such as "Payment schedule".
- **Figure** (Manrope 600, 28 to 36px fluid, 1.1, tabular): headline money and count figures, such as the owner-confirmed figures row.
- **Lead** (Inter 400, 18px, 1.6): section ledes and the hero pitch, measure about 46ch.
- **Body** (Inter 400, 16px, 1.55): default text. Paragraphs wrap pretty; headings balance.
- **Button** (Inter 600, 15px; 16px large, 13px small).
- **Label** (Inter 500, 13px, 1.3): form labels; table headers use 12px 500 in ink-2. Hints are 13px in ink-2.

All h1 to h3 use Manrope 700 with -0.022em tracking and no synthesized weights by default; a heading that is visually a label (footer column titles) is reset to Inter 14px 600 with normal tracking.

### Named Rules
**The Tabular Money Rule.** Every money amount, balance, count and rate uses tabular numerals via the `num` utility (also applied to number inputs and `td.num` cells, which right-align). Columns of figures must line up digit for digit.

**The Codes-Only Mono Rule.** Monospace is reserved for literal strings a person copies or verifies character by character: tracking URLs (`ads2pub.com/t/your-code`), wallet addresses, TxRef transaction references, IFSC codes and similar IDs. Numbers are not codes; they use Inter or Manrope with `num`. This is an intentional exception the owner keeps even though Hallmark's linter flags monospace.

**The Two Scales Rule.** Public pages use the named fluid scale above (display, page, section, subhead, title, lead, figure). Operate screens (admin, publisher, traffic) keep Tailwind's default text-xs to text-3xl sizes for density. Do not mix the named scale into dashboards or Tailwind sizes into public headings.

**The Quiet Case Rule.** Sentence case everywhere. No uppercase eyebrows or tracked-out labels.

## Layout

Content sits in a 1344px container (1280px of content inside a 32px gutter), on a 12-column grid used asymmetrically: the hero splits 7/5 with the headline bottom-aligned against the pitch, section heads split 6/6, and content blocks split 4 then 7 with a one-column gap. Sections never default to a centred heading over three equal cards.

Spacing runs on an 8px base (4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96, 112px). Section padding is 112px on desktop, 80px under 64rem (with a 24px gutter) and 56px under 40rem (with a 16px gutter). The sticky nav is 72px tall (64px on mobile) and anchor scrolling clears it by 16px.

Breakpoints follow Tailwind: sm 640px, md 768px, lg 1024px, xl 1280px. The navbar collapses to a menu button below lg; the hero convergence strip switches to a vertical lane under md; buttons go full width under 640px. Pages never scroll horizontally.

## Elevation & Depth

The system is flat at rest. Depth is built from 1px hairlines and three paper tones (paper, paper-2, paper-3), with the charcoal band as the only strong value shift. Shadows exist in exactly two weights.

### Shadow Vocabulary
- **Card hairline shadow** (`box-shadow: 0 1px 2px rgb(16 28 25 / 0.05)`): a barely-there lift for the tracking-link chip and resting cards that need to separate from paper-2.
- **Pop shadow** (`box-shadow: 0 18px 40px -18px rgb(16 28 25 / 0.32)`): floating layers only, such as the leadership profile dialog.

### Named Rules
**The Hairline-First Rule.** Separate with a 1px rule before reaching for a shadow. If a surface needs a shadow to be seen, it probably needs a border or a tonal step instead.

## Shapes

Corners are gently squared and graded by size: 3px on lane nodes, 4px on badges, chips and skeletons, 6px on buttons, fields and nav links, 10px on cards, the link chip and dialogs. Full rounding is reserved for small circular source logos and avatars; nothing else is pill-shaped.

The signature geometry comes from the logo kit: 8px emerald strokes with round joins that run straight, bend through an S-curve and merge into one channel, then a 4px channel that ends on square checkpoint nodes (14 by 16px, with a larger 28 by 32px payout node). The payout band repeats the same lane in pale emerald on charcoal. This lane is the only ornament in the system.

The logo is always the official kit lockup from `public/brand`: primary on light grounds, reverse on charcoal, at least 120px wide, proportions untouched, never with gradients or shadows.

## Components

### Buttons
Exact, firm and quiet: they press down 1px rather than glow.
- **Shape:** gently squared (6px), 44px tall by default, 48px large, 36px small; Inter 600 15px, no wrapping.
- **Primary:** Corporate Emerald with white text; hover deepens, press deepens again.
- **Secondary:** paper with ink text and a 1px hairline; hover moves to off-white paper and a strong hairline, press to pressed paper.
- **Inverse:** pale emerald with charcoal text, used only on the charcoal band.
- **Danger:** error red with white text, used only for destructive admin actions, never beside a primary.
- **States:** colour transitions at 180ms on the standard ease; active translates 1px down at 120ms; disabled at 50% opacity with a not-allowed cursor; focus is a 2px emerald outline offset 2px (pale emerald on charcoal).

### Text Links
- **Arrow link:** emerald 600 with a 30%-emerald underline that turns solid on hover while the arrow slides 3px right.

### Badges
- **Style:** 24px tall, 4px corners, Inter 500 12px, a pale semantic ground with its own semantic text (brand, success, warning, error, info, or neutral paper-2).
- **Rule:** a badge always carries text; never a bare coloured dot. The leadership Founder badge is a brand badge with a small crown icon, required by the leadership PRD.

### Cards / Containers
- **Corner Style:** 10px.
- **Background:** paper with a 1px hairline.
- **Shadow Strategy:** none at rest; the card hairline shadow only where a card sits on paper-2 (see Elevation & Depth).
- **Internal Padding:** 24 to 32px on public pages; dashboards follow their own density.
- **Rule:** never nest a card inside a card.

### Inputs / Fields
- **Style:** 44px tall, 6px corners, 1px hairline, paper ground, Inter 15px; labels 13px 500 above, hints 13px ink-2 below.
- **Focus:** border turns emerald with a 3px emerald-wash halo; no browser outline.
- **Error:** border turns error red with an error-subtle halo on focus (`aria-invalid`).
- **Disabled:** off-white paper ground with muted text.

### Data Tables
- **Header:** off-white paper, Inter 500 12px in ink-2, hairline under.
- **Rows:** 12px by 16px cells, hairline dividers, off-white hover; numeric cells right-aligned with tabular numerals.
- **On charcoal:** the same structure with rule-dark hairlines and on-dark-2 secondary text.

### Navigation
- **Bar:** sticky, paper ground, hairline under, 72px; kit lockup at 30px tall on the left edge.
- **Links:** Inter 500 14px in ink-2 with 6px-cornered hover fills of off-white paper; login as a small secondary button, sign up as a small primary.
- **Mobile:** below lg a secondary icon button opens a full-width list of 48px rows divided by hairlines.

### Footer
- **Style:** charcoal mast with the reverse lockup, a short description in on-dark-2, and link columns whose titles are Inter 14px 600 in white; links are on-dark-2 and turn white with an underline on hover.

### Convergence Strip (signature)
The hero's mechanism diagram. Three source rows (circular logos with names) feed 8px emerald lanes that S-curve into the tracking-link chip (10px corners, 2px emerald border, the URL in monospace). One 4px channel then runs through four checkpoints under "Today" and "Next day" brackets. Motion: lanes draw in over 900ms with 110ms stagger, the channel fills over 1700ms from 1000ms, and each node lights 420ms after the last. On mobile the same flow runs vertically. Under reduced motion it renders fully drawn.

### Intentional Exceptions (owner-pinned)
- **Figures row:** the quiet row of three owner-confirmed figures directly under the hero (off-white paper band, hairline dividers, Figure type with tabular numerals, labels below in ink-2) was approved in the owner's layout sketch. It is a pinned exception for the homepage, not a pattern to repeat under other heroes, and its figures must stay owner-confirmed.
- **Founder badge:** the brand badge on the founder's leadership card is required by the leadership PRD.
- **Monospace for codes** and **Tailwind's default sizes on Operate screens:** see The Codes-Only Mono Rule and The Two Scales Rule in Typography.

### Motion
Durations: 120ms press, 180ms hover, 240ms standard, 380ms component entrance, 620ms hero entrance, 64ms stagger. Eases: standard `cubic-bezier(0.2, 0.65, 0.3, 1)` and out `cubic-bezier(0.16, 1, 0.3, 1)`. Sections reveal once (16px rise and fade, staggered); skeletons pulse at 1.4s. The profile dialog is a native dialog that fades and lifts 16px from 98% scale over a fading charcoal scrim. Reduced motion collapses all animation and transition to near zero.

## Do's and Don'ts

### Do:
- **Do** keep emerald (#006B4F) on actions, active states, links, focus and the brand lanes, around 10% of a public screen.
- **Do** use Manrope 700 for headings with -0.022em tracking and Inter for everything else.
- **Do** apply the `num` utility (tabular numerals) to every money amount, balance and count, and right-align numeric table columns.
- **Do** reserve monospace for literal codes: tracking URLs, wallet addresses, TxRef, IFSC and similar IDs.
- **Do** use the named fluid type scale on public pages and Tailwind's text-xs to text-3xl sizes on Operate screens.
- **Do** separate surfaces with 1px #DFE5E1 hairlines and paper tones before adding shadow.
- **Do** use the official kit lockups: primary on light, reverse on charcoal, at least 120px wide.
- **Do** draw any new diagram or motif from the lane geometry: 8px strokes, S-curve convergence, square nodes.
- **Do** give every badge a text label and every status a semantic colour pair.
- **Do** play motion once and make every animated surface fully legible under reduced motion.

### Don't:
- **Don't** use gradients, gradient text, glassmorphism, glows, neon, indigo or purple.
- **Don't** place more than one charcoal band in a page body.
- **Don't** set headings or labels in uppercase or add eyebrow labels above headings.
- **Don't** put coloured icon tiles above headings, build bento grids, or nest cards inside cards.
- **Don't** pill-round buttons, fields or cards; full rounding is only for circular logos and avatars.
- **Don't** set numbers in monospace; numbers use tabular Inter or Manrope.
- **Don't** add shadows beyond the card hairline shadow and the pop shadow.
- **Don't** recolour, stretch, add effects to or redraw the logo.
- **Don't** publish invented figures, testimonials or customer logos.
