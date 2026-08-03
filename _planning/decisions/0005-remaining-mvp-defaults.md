# ADR-0005: Remaining MVP defaults (collect model, amount, failure, lifecycle, PSP, tenancy)

- **Status:** Accepted
- **Date:** 2026-08-03
- **Resolves:** Q4, Q5, Q6, Q7, Q9, Q10 (`../spec/07-open-questions.md`)
- **Deciders:** user (delegated: "no preference" → adopt recommendations), Claude

## Context

With Q1-Q3 and Q8 settled ([ADR-0001](0001-payer-auth-none-mvp-non-deployable.md)..[ADR-0004](0004-structured-input-mvp-nl-deferred.md)),
the remaining questions were lower-stakes given the non-deployable practice
framing. The user delegated them to the recommended defaults.

## Decisions

- **Q4 — Collect model:** **async request-to-pay**. The collect records a `pending`
  `collection_attempt`; status resolves **poll-first** (a mock/internal signed
  callback flips it in the practice build). No "paid" is over-claimed.
- **Q5 — On failure:** **failed is terminal**; retrying mints a new link. `:collect`
  stays a singleton method. The `collection_attempt` ledger makes promoting to a
  sub-collection later a non-rewrite.
- **Q6 — Amount:** **fixed at creation**, immutable after presentation.
- **Q7 — Link lifecycle:** **single-use, 24h default TTL** (creator-overridable),
  **revocable via a one-time `management_token`** returned at creation (the
  revocation path that survives anonymous create — see [ADR-0003](0003-anonymous-create.md)).
  Single-use is enforced on the **collect trigger** via the atomic state guard.
- **Q9 — PSP:** not applicable in the practice build — the rail is **fully mocked**
  behind the Provider port. Revisit when a real rail is chosen.
- **Q10 — Tenancy/compliance:** **single-tenant** with a `merchant_id` seam.
  At-rest encryption of sensitive columns, retention/purge, and the split audit
  store are **retained as recommended** (cheap now); they may be simplified for a
  pure practice run, but the seams stay.

## Consequences

- Completes the decision set. Propagate ADRs 0001-0005 through the spec + blueprint
  in one pass; the spec then becomes the confirmable artifact.
- The state machine and `collection_attempt` ledger already in
  [`06-domain-model.md`](../spec/06-domain-model.md) support all of the above without
  structural change; `payment_link` gains a `management_token` column.
