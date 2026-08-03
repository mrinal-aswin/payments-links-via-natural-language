# ADR-0009: Real rail behind a live-provider flag + sandbox smoke gate

- **Status:** Accepted
- **Date:** 2026-08-03
- **Deciders:** user, Claude

## Context

M3 wires a "real" rail. The practice build has no real PSP, so the real rail is a
**SandboxProvider** (a stand-in with signed settlement webhooks). Enabling it must be
safe and reversible.

## Decision

The provider is chosen by a **factory** from `LIVE_RAIL_ENABLED` + a **sandbox smoke
test**: `live && smokeOk -> SandboxProvider`, else `MockProvider` (the default and the
**rollback** — a flag flip back to mock, no code change). Settlement arrives via an
**HMAC-signed webhook** (`/webhooks/rail`, 5-minute tolerance, replay-safe); poll remains
the fallback and no "paid" is trusted without a verified signal. `LIVE_RAIL_ENABLED` still
requires `PAYER_AUTH_ENABLED` (ADR-0001/0007), and a genuine live rail still needs a real
PSP the operator configures.

## Consequences

- Adding the real rail is a config + adapter change behind the existing Provider port.
- A failing smoke test blocks enablement (falls back to mock).
- Webhooks are signature- and timestamp-verified; replays are idempotent no-ops.
