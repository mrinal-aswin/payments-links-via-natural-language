# UI — Design System (Stripe-inspired "Stripi", M5)

> **Supersedes the M4 Nomod-inspired theme.** Canonical spec: root
> [DESIGN.md](../../DESIGN.md). ADR: [0010](../decisions/0010-adopt-stripi-design-language.md).
> Our own product **Collect** in a Stripe-*inspired* language — never Stripe's/Stripi's
> name, logo, or domain.

A financial-infrastructure aesthetic: deep-navy ink, a single electric-indigo CTA, a
gradient-mesh hero, Inter-300 display with negative tracking, tabular money figures, pill
buttons, cream-band interludes, and a dark dashboard shell.

## Color tokens (CSS variables)
- **Brand:** `--primary #533afd`, `--primary-deep #4434d4`, `--primary-press #2e2b8c`, `--primary-soft #665efd`, `--primary-subdued #b9b9f9`, `--brand-dark-900 #1c1e54`
- **Ink:** `--ink #0d253d` (body text — never pure black), `--ink-2 #273951`, `--ink-mute #64748d`, `--on-primary #fff`
- **Surface:** `--canvas #fff`, `--canvas-soft #f6f9fc`, `--canvas-cream #f5e9d4`, `--hairline #e3e8ee`, `--hairline-input #a8c3de`
- **Gradient accents (mesh only, NEVER buttons):** `--ruby #ea2261`, `--magenta #f96bee`, `--lemon #9b6829`
- **Shadow base:** `rgba(0,55,112,.08)`

## Type — Inter 300 (Sohne substitute), `ss01` global, `tnum` on money
- Display 56/48/32/26 px, **weight 300**, negative tracking -1.4 → -0.26px, line-height ~1.1
- Heading 22/20; body 16/15 (weight 300, tracking 0); **body-tabular 14 (`tnum`, -0.42px)**
- Buttons weight 400; caption 13 (`tnum`); micro-cap 10 uppercase
- Load Inter 300+400; fall back to SF Pro Display → system-ui. **Never render money without `tnum`.**

## Shape / elevation / spacing
- **Radius:** xs 4 · sm 6 (inputs) · md 8 · lg 12 (cards) · xl 16 · **pill 9999 (all buttons)**
- **Elevation 1:** `rgba(0,55,112,.08) 0 1px 3px` · **2:** `… 0 8px 24px` · **3:** the gradient mesh
- **Spacing:** 8px base (2/4/8/12/16/24/32/64)

## Signature components
- `button-primary-pill` (indigo — the only filled CTA per band), `button-secondary` (indigo outline), `button-on-dark` (navy)
- `card-feature-light` / `card-pricing` (white + hairline), `card-pricing-featured` / dashboard (navy, white text), `card-cream-band` (warm interlude)
- `text-input` (sm radius, `hairline-input`; focus → indigo), `pill-tag-soft` (subdued indigo)
- **Gradient-mesh hero backdrop**; **tabular-figure money type**

## Both themes
Light is the brand default (white canvas). The **dashboard/app track flips to a dark-navy
shell** (`brand-dark-900` surfaces, white text) — used for the payer/status "app" frames.
A full dark mode redefines the same tokens; keep contrast **AA** on both grounds.

## Do / Don't (from DESIGN.md)
Reserve indigo for filled CTAs + link emphasis (sparingly, one per band); display always
weight 300 with negative tracking; `tnum` on every money cell; `ss01` global. **Don't**
bump display > 300, add accents outside the gradient stops, use indigo as body text,
shrink button padding below `8px 16px`, or replace pills with rounded-rects.
