# ADR-0003: Anonymous link creation in the MVP

> **SUPERSEDED by [ADR-0008](0008-authenticated-merchant-create.md) (M3):** authenticated
> merchant create + velocity caps are now implemented behind a port (feature-flagged,
> default off). The anonymous rationale below is the historical MVP choice.

- **Status:** Superseded by ADR-0008
- **Date:** 2026-08-03
- **Resolves:** Q3 (`../spec/07-open-questions.md#q3`)
- **Deciders:** user, Claude

## Context

Q3 asked who may mint a link. The dominant real-world abuse of such a product is
legitimate-looking scam links on a trusted domain, which authenticated create +
velocity caps + revocation are meant to blunt.

## Decision

**Anonymous create** — no merchant authentication to mint an intent/link.

## Rationale

Consistent with the practice, non-deployable framing (see [ADR-0001](0001-payer-auth-none-mvp-non-deployable.md)):
with no live rail and no payer auth, merchant auth would be ceremony without a
threat to defend against in the demo. The user chose the lowest-friction path
knowingly.

## Consequences

- **No `Authorization: Bearer` on create** in the MVP API contract; `merchant_id`
  becomes a nullable/`anonymous` seam kept for a future multi-tenant flip.
- **Revocation loses its natural owner.** With no merchant identity, the only way to
  let a creator revoke their own link is to return a **one-time management token**
  at creation (a capability the creator keeps). MVP option: return a
  `management_token` alongside the link, or drop revocation to TTL-only. → folds
  into Q7 (link lifecycle).
- **Abuse controls that don't need identity still apply:** per-IP rate limiting on
  create, amount caps, uniform-404 token hygiene. Per-merchant velocity caps are
  moot without a merchant.
- Reinforces the **non-deployable** banner — anonymous create + no payer auth must
  never reach a live rail.
- Supersede with authenticated create when the project moves toward deployment.
