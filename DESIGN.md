---
version: alpha
name: Stripi-design-analysis
description: An inspired interpretation of Stripi's design language — a financial-infrastructure brand built on a deep navy ink, an electric indigo primary, and a recurring atmospheric gradient mesh that occupies the upper third of nearly every marketing page. The system pairs the proprietary Sohne family at thin (300) weights with negative letter-spacing for editorial-density display headlines, and uses tabular-figure body type where money and numerics matter. Buttons are tight-radius pills, cards live on near-white surfaces, and the dashboard track flips polarity to a familiar dark-app shell.

colors:
  primary: "#533afd"
  primary-deep: "#4434d4"
  primary-press: "#2e2b8c"
  primary-soft: "#665efd"
  primary-bg-subdued-hover: "#b9b9f9"
  brand-dark-900: "#1c1e54"
  ink: "#0d253d"
  ink-secondary: "#273951"
  ink-mute: "#64748d"
  ink-mute-2: "#61718a"
  on-primary: "#ffffff"
  canvas: "#ffffff"
  canvas-soft: "#f6f9fc"
  canvas-cream: "#f5e9d4"
  hairline: "#e3e8ee"
  hairline-input: "#a8c3de"
  ruby: "#ea2261"
  magenta: "#f96bee"
  lemon: "#9b6829"
  shadow-blue: "#003770"

typography:
  display-xxl: { fontFamily: "Inter, 'SF Pro Display', system-ui, sans-serif", fontSize: 56px, fontWeight: 300, lineHeight: 1.03, letterSpacing: -1.4px, fontFeature: ss01 }
  display-xl:  { fontFamily: "Inter, 'SF Pro Display', system-ui, sans-serif", fontSize: 48px, fontWeight: 300, lineHeight: 1.15, letterSpacing: -0.96px, fontFeature: ss01 }
  display-lg:  { fontFamily: "Inter, 'SF Pro Display', system-ui, sans-serif", fontSize: 32px, fontWeight: 300, lineHeight: 1.1, letterSpacing: -0.64px, fontFeature: ss01 }
  display-md:  { fontFamily: "Inter, 'SF Pro Display', system-ui, sans-serif", fontSize: 26px, fontWeight: 300, lineHeight: 1.12, letterSpacing: -0.26px, fontFeature: ss01 }
  heading-lg:  { fontFamily: "Inter, 'SF Pro Display', system-ui, sans-serif", fontSize: 22px, fontWeight: 300, lineHeight: 1.1, letterSpacing: -0.22px, fontFeature: ss01 }
  heading-md:  { fontFamily: "Inter, 'SF Pro Display', system-ui, sans-serif", fontSize: 20px, fontWeight: 300, lineHeight: 1.4, letterSpacing: -0.2px, fontFeature: ss01 }
  body-lg:     { fontFamily: "Inter, 'SF Pro Display', system-ui, sans-serif", fontSize: 16px, fontWeight: 300, lineHeight: 1.4, letterSpacing: 0, fontFeature: ss01 }
  body-md:     { fontFamily: "Inter, 'SF Pro Display', system-ui, sans-serif", fontSize: 15px, fontWeight: 300, lineHeight: 1.4, letterSpacing: 0, fontFeature: ss01 }
  body-tabular:{ fontFamily: "Inter, 'SF Pro Display', system-ui, sans-serif", fontSize: 14px, fontWeight: 300, lineHeight: 1.4, letterSpacing: -0.42px, fontFeature: tnum }
  button-md:   { fontFamily: "Inter, 'SF Pro Display', system-ui, sans-serif", fontSize: 16px, fontWeight: 400, lineHeight: 1.0, letterSpacing: 0, fontFeature: ss01 }
  caption:     { fontFamily: "Inter, 'SF Pro Display', system-ui, sans-serif", fontSize: 13px, fontWeight: 400, lineHeight: 1.4, letterSpacing: -0.39px, fontFeature: tnum }
  micro-cap:   { fontFamily: "Inter, 'SF Pro Display', system-ui, sans-serif", fontSize: 10px, fontWeight: 400, lineHeight: 1.15, letterSpacing: 0.1px, fontFeature: ss01 }

rounded: { xs: 4px, sm: 6px, md: 8px, lg: 12px, xl: 16px, pill: 9999px }
spacing: { xxs: 2px, xs: 4px, sm: 8px, md: 12px, lg: 16px, xl: 24px, xxl: 32px, huge: 64px }
---

> **Adopted for the `Collect` UI (M5).** This is our own product rendered in a
> Stripe-*inspired* design language — never Stripe's/Stripi's name, logo, or domain as
> branding. Sohne is proprietary; we substitute **Inter 300** with `ss01` + negative
> tracking, and `tnum` on money cells. This supersedes the M4 Nomod-inspired theme
> (see [ADR-0010](_planning/decisions/0010-adopt-stripi-design-language.md)).

## Overview

The design language opens with a **gradient mesh** — a wide horizontal band of pastel
cream, sherbet orange, lavender, electric indigo, and ruby pink occupying the upper third
of the page. Type and product UI float above it on `canvas` (white); the lower portion
returns to white, feature bands on `canvas-soft`, and dashboard mockups composited as deep
navy panels.

Two primary color roles: **Indigo** (`#533afd`) is the signature CTA — used sparingly,
one filled pill per band. **Deep navy** (`#0d253d`) is the universal body text and the
fill of dashboard mockups / the featured pricing tier / dark-app surfaces. Ruby + magenta
live inside the gradient and as accent dots — never button colors.

Typography is **Inter (Sohne substitute) at weight 300 with negative letter-spacing** —
the editorial-density display signature. Display 32–56px use -1.4 to -0.64px tracking;
body uses 0; tabular caption cells use `tnum`. `ss01` is enabled globally.

## Key characteristics
- Gradient-mesh backdrop on the marketing hero.
- Single-indigo CTA hierarchy: filled `primary` pill is the only filled button per band.
- Inter thin (300) display tier with negative tracking (-1.4px → -0.2px).
- Tabular figures (`tnum`) on every money/numeric cell — the quiet financial-data signal.
- Dark-app dashboard track: deep-navy product panels above white canvas.
- Pill buttons (9999px) with tight `8px 16px` padding.
- Cream-band feature cards (`canvas-cream`) as a warm interlude.

## Do / Don't
- **Do** reserve `primary` for filled CTAs + link emphasis (sparingly); render display at
  weight 300 with negative tracking; use `tnum` on money; apply `ss01` globally.
- **Don't** bump display weight above 300; add accent colors outside the gradient stops;
  use indigo as body text; shrink button padding below `8px 16px`; replace pills with
  rounded-rects; render money without `tnum`.

## Elevation
| Level | Treatment |
|---|---|
| 1 | `box-shadow: rgba(0,55,112,.08) 0 1px 3px` — card lift on white |
| 2 | `rgba(0,55,112,.08) 0 8px 24px, rgba(0,55,112,.04) 0 2px 6px` — floating panels |
| 3 | Gradient mesh backdrop — the primary depth medium |

## Components (summary)
- **button-primary-pill** — bg `primary`, text white, `button-md`, pill, `8px 16px`; pressed → `primary-press`.
- **button-secondary** — bg `canvas`, text `primary`, 1px `primary` border, pill.
- **button-on-dark** — bg `brand-dark-900`, text white, pill.
- **text-input** — bg `canvas`, `body-md`, `sm` radius, 1px `hairline-input`; focus → `primary` border.
- **card-feature-light / card-pricing** — `canvas`, 32px pad, `lg` radius, 1px `hairline`.
- **card-pricing-featured / card-dashboard-mockup** — `brand-dark-900` (or navy chrome), white text.
- **card-cream-band** — `canvas-cream`, `ink` text — the warm interlude.
- **pill-tag-soft** — bg `primary-bg-subdued-hover`, text `primary-deep`, `micro-cap`, pill.
- **Gradient Mesh Backdrop** — cream → orange → lavender → indigo → ruby, washed across the upper third.
- **Tabular-Figure Money Type** — `tnum` on every money/count/transaction value.

## Responsive
| Name | Width | Changes |
|---|---|---|
| Desktop | ≥1024 | pricing 4-up; full composite |
| Tablet | 768–1023 | pricing 2-up; composite → 2 panels |
| Mobile | <768 | pricing 1-up; hamburger; display 56 → 36px |

Touch targets ≥40px (44px on small screens). Display stair-steps 56 → 48 → 32 → 26 → 22px.

_Full source spec (all tokens, component contracts, source pages) is preserved in the
frontmatter above and mirrored in `_planning/ui/design-system.md`._
