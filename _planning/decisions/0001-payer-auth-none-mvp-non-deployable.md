# ADR-0001: No payer authentication in the MVP — MVP is non-deployable

> **SUPERSEDED by [ADR-0007](0007-payer-auth-at-capture.md) (M3):** payer auth at capture is
> now implemented behind a port (feature-flagged, default off). The deferral below is the
> historical MVP rationale.

- **Status:** Superseded by ADR-0007
- **Date:** 2026-08-03
- **Resolves:** Q1 (`../spec/07-open-questions.md#q1`)
- **Deciders:** user, Claude

## Context

The collect is an irreversible money-moving side-effect. The adversarial review
established that if link possession is the only thing standing between a holder and
the collect, the utility becomes an unauthenticated charge endpoint the moment a
real rail is attached. Q1 asked how the payer proves identity independent of link
possession.

## Decision

**No payer authentication in the MVP.** Consequently the MVP is **explicitly
non-deployable** and **forbidden from touching a live payment rail**. The rail
stays mocked; the collect is a demonstration of the mechanism only.

## Rationale

This is a practice build. The user chose to skip payer auth knowing the
consequence. Recording the *non-deployable* label loudly is the safety control
that replaces the missing auth: the insecure pattern cannot silently reach
production because production is gated behind adding payer auth first.

## Consequences

- The README and CLI must carry a loud **"non-deployable / no live rail"** banner.
- A live-rail feature flag must default off and refuse to flip until payer auth
  exists (that flip becomes the trigger to supersede this ADR).
- `05-security-model.md` MVP baseline drops the payer-auth row; every other control
  (leak-proof page, exactly-once, terms freeze, uniform 404) still stands — they
  are cheap and keep the mechanism honest.
- `04-server-api-contract.md`: the `:collect` body no longer requires a
  `payer_auth` block in the MVP (it remains the documented production path).
- Revisit when the project moves from practice to anything shareable.
