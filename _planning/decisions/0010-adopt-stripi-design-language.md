# ADR-0010: Adopt the Stripe-inspired "Stripi" design language for the UI

- **Status:** Accepted (supersedes the M4 Nomod-inspired theme)
- **Date:** 2026-08-03
- **Deciders:** user, Claude

## Context

M4 shipped a Nomod-inspired blue-gradient theme. The user provided a full Stripe-inspired
design system (root [DESIGN.md](../../DESIGN.md)) and asked to adopt it.

## Decision

Adopt the **"Stripi" design language** for the Collect UI: deep-navy ink (`#0d253d`), a
single electric-indigo CTA (`#533afd`), a gradient-mesh hero, **Inter-300** display with
negative tracking, **tabular money figures** (`tnum`), **pill buttons**, cream-band cards,
and a **dark dashboard shell**. This is our own product **Collect** in a Stripe-*inspired*
language — never Stripe's/Stripi's name, logo, or domain as branding. Sohne is proprietary
→ substitute **Inter 300** with `ss01` + negative tracking.

## Rationale

The user pinned the direction explicitly (their words win). The re-theme is low-risk: M4's
component structure, flows, and API integration are unchanged — only the design tokens and
a few component shapes (pills, gradient mesh, dark shell) change.

## Consequences

- **Theme as a data change:** re-skin lives in `web/src/styles.css` + tokens + minor
  component tweaks; no re-architecture. Flows/tests from M4 stay.
- A new **M5** milestone tracks the re-skin. **DESIGN.md is the canonical design source of
  truth**; `_planning/ui/design-system.md` mirrors it.
- Accessibility re-checked against the new palette (indigo on white/navy; `tnum` money).
- The M4 mockup artifact is re-rendered in the Stripi theme.
