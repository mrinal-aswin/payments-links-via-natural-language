# ADR-0007: Payer authentication at capture (the deployability gate)

- **Status:** Accepted (supersedes [ADR-0001](0001-payer-auth-none-mvp-non-deployable.md))
- **Date:** 2026-08-03
- **Resolves:** the M3 deployability gate; supersedes the ADR-0001 deferral
- **Deciders:** user, Claude

## Context

[ADR-0001](0001-payer-auth-none-mvp-non-deployable.md) deferred payer auth and made the
MVP non-deployable: link possession alone reaching the collect trigger is an
unauthenticated charge endpoint the moment a real rail is attached. M3 closes that gate.

## Decision

**Payer authentication is required at capture** behind a `PayerAuthenticator` port,
**feature-flagged** by `PAYER_AUTH_ENABLED` (default OFF — M1/M2 behaviour is unchanged
so the non-deployable practice build still works). When ON, `:collect` requires a valid
payer session bound to the specific link token: the payer starts a challenge
(`/auth/start`), verifies a one-time code (`/auth/verify` → session), and passes the
session on collect. The practice build ships a **stub OTP authenticator** (no real
delivery); a real build swaps in email/SMS OTP or a wallet-app session.

## Consequences

- The ADR-0001 "non-deployable because no payer auth" blocker is removed **when the flag
  is on**. A live rail additionally requires a real PSP (still a sandbox here) — see
  [ADR-0009](0009-sandbox-real-rail.md).
- `04-server-api-contract.md`'s deferred payer-auth block is now implemented behind the
  port; auth failures are audited and never reveal whether an intent exists.
- Default remains OFF, so nothing insecure silently bakes in; enabling it is the explicit
  deployability step.
