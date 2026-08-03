# ADR-0008: Authenticated merchant create + per-merchant velocity caps

- **Status:** Accepted (supersedes [ADR-0003](0003-anonymous-create.md))
- **Date:** 2026-08-03
- **Resolves:** M3 authenticated create; supersedes the anonymous-create MVP choice
- **Deciders:** user, Claude

## Context

[ADR-0003](0003-anonymous-create.md) chose anonymous create for the practice MVP. The
dominant real-world abuse is legitimate-looking scam links on a trusted domain, blunted
by an authenticated creator + per-merchant velocity caps.

## Decision

**Create may require merchant authentication** behind a `MerchantAuthenticator` port,
**feature-flagged** by `MERCHANT_AUTH_ENABLED` (default OFF — anonymous create still works
for the practice build). When ON, create requires an API key → `merchant_id` (persisted
instead of `anonymous`), and enforces a **per-merchant velocity cap**. The practice build
ships a stub API-key authenticator; a real build swaps in the real key store + KYC tiers.

## Consequences

- `merchant_id` (already a nullable seam) is populated when auth is on; the anonymous path
  is disabled in a deployable build.
- Per-merchant velocity caps return `429 rate_limited` (retryable) past the cap.
- Default OFF preserves M1/M2 behaviour; enabling it is part of the deployability step.
