# 07 — Open Questions (the brainstorm core)

> **This is the to-and-fro.** Each question has a recommendation, but none is
> settled until we agree and it becomes an [ADR](../decisions/). They are ordered
> **most-decision-shaping first** — resolving Q1–Q3 unblocks most of the rest.
>
> How to answer: for each, pick an option (or push back), and I'll write the ADR
> and update the affected spec/blueprint files.

Legend: [P0] blocks whether the MVP is deployable · [P1] shapes the contract/data
model · [P2] tuning within an agreed shape.

---

## Q1 — Payer authentication at capture [P0]
> **RESOLVED → [ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md):
> No payer auth in the MVP; the MVP is explicitly non-deployable and blocked from a
> live rail.** (Option C.)

**How does the payer prove identity *independent of link possession* in the MVP?**

This is the security spine. If both the view and the authorize side are reachable
by the same anonymous link-holder, the MVP becomes a working *unauthenticated
charge endpoint* the moment a real rail is attached.

| # | Option |
|---|--------|
| A | **OTP** to a payer contact (email/SMS) the merchant supplies at link creation |
| B | Authenticated **wallet/app session** (the native UPI-app confirmation *is* the auth) |
| C | **No payer auth** — MVP explicitly labelled *non-deployable*, forbidden from a live rail |

**Recommendation:** **A** as the minimum real proof in the MVP; treat **B** as the
production wallet path. Fall back to **C** (with a loud README label) only if OTP
genuinely can't ship.

---

## Q2 — Rail & currency, and the AED-vs-UPI contradiction [P0][P1]
> **RESOLVED → [ADR-0002](../decisions/0002-currency-aed-generic-rail.md): Go with
> AED; not UPI-specific. Single-currency AED MVP over one generic assumed rail;
> `ranjit@upi` is treated as an opaque generic alias, not a UPI VPA.**

**UPI/INR-only for MVP, or multi-rail from day one — and how do we resolve that
the brief says "AED 500" but `ranjit@upi` is a UPI VPA that settles INR only?**

An AED collect via a UPI VPA is **uncollectable** — this is a real contradiction
in the example, not a detail. It fixes the collect fields, the rail↔currency
admissibility matrix, whether `provider` is a real abstraction, and i18n scope.

| # | Option |
|---|--------|
| A | **UPI/INR-only MVP**; rail registry designed in, one rail wired |
| B | Multi-rail MVP (UPI + a non-UPI AED rail) with a full admissibility matrix |
| C | UPI-only; treat the AED in the example as an error in the brief |

**Recommendation:** **A** — UPI/INR-only MVP with the data-driven rail+currency
registry *seam* in place; treat AED as illustrative of the future multi-rail
target. Enforce a rail↔currency admissibility check at creation so an
uncollectable intent can never be minted. **I need your call on what the example
should really be: AED via a non-UPI rail, or INR via UPI?**

---

## Q3 — Merchant identity on create [P1]
> **RESOLVED → [ADR-0003](../decisions/0003-anonymous-create.md): Anonymous create.**
> Revocation therefore needs a returned management token or drops to TTL-only (folds
> into Q7). Per-IP rate limiting + amount caps still apply.

**Anonymous, authenticated, or authenticated + KYC risk tiering?**

The product's dominant real-world abuse is *legitimate-looking scam links on your
own trusted domain*, not token enumeration. This drives `created_by`, velocity
caps, revocation, and payout holds.

| # | Option |
|---|--------|
| A | Anonymous create (fastest, highest abuse) |
| B | **Authenticated merchant (API key) + per-merchant velocity caps + revocation API** |
| C | Authenticated + KYC risk tiering + payout holds/clawback |

**Recommendation:** **B** in the MVP; defer KYC/payout holds to production. Never
ship anonymous create.

---

## Q4 — Is "collect" synchronous capture or async request-to-pay? [P1]
**And is there a reliable payment callback for personal P2P VPAs?**

For personal P2P UPI there is often *no* reliable payment callback, so "paid" may
be genuinely unknowable and single-use cannot be honestly enforced on payment.

| # | Option |
|---|--------|
| A | **Async request-to-pay**, reconcile by poll + webhook where available |
| B | Synchronous capture via a merchant/PSP with a real callback |
| C | P2P VPA only; accept that payment confirmation may be unavailable |

**Recommendation:** **A** with poll-first + webhook-fast-follow; do **not**
promise a "paid" status for personal P2P VPAs until a PSP provides a callback.

---

## Q5 — Is a failed collect terminal? [P1]
**Mint a new link on failure, or let one intent carry multiple collect attempts?**

| # | Option |
|---|--------|
| A | **Failed is terminal**; retry mints a new intent/link (singleton `:collect` method) |
| B | Multiple attempts per intent (a `collects` sub-collection) |
| C | Bounded retry (failed→triggered) with max-attempt/backoff |

**Recommendation:** **A** in the MVP. The `collection_attempt` ledger already
exists, so promoting to a sub-collection later is a non-rewrite if this flips.

---

## Q6 — Amount model [P2]
**Fixed at creation, or payer-entered (open/donation) — and how is currency
defaulting handled?**

| # | Option |
|---|--------|
| A | **Fixed at creation**, payer cannot alter |
| B | Payer-entered with server-side min/max caps |
| C | Fixed, but a defaulted currency is surfaced + confirmed on the confirm screen |

**Recommendation:** **A**, immutable after presentation. Mark any *defaulted*
currency (bare "500" → ?) as `source=default/low-confidence` and force it onto
the confirmation screen so a silent INR/AED/USD mix is impossible.

---

## Q7 — Link lifecycle [P2]
**Single-use vs reusable, default TTL, revocable after sharing?**

| # | Option |
|---|--------|
| A | **Single-use, short TTL (24h), revocable** |
| B | Reusable with a `max_uses` counter, revocable |
| C | Reusable, no expiry (rejected — highest abuse) |

**Recommendation:** **A** with creator-overridable expiry + a revocation API.
Enforce single-use on the *collect trigger* (atomic state guard), and don't
claim it's enforced on *payment* for P2P where no callback exists (see Q4).

---

## Q8 — Parser input for the MVP [P1]
> **RESOLVED → ADR-0004, then SUPERSEDED by
> [ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md): the rules-first
> deterministic NL parser IS the MVP front-end; only the LLM fallback is deferred.**
> The flagged tension is resolved — the MVP now does the headline NL thing via rules.

**Structured JSON / CLI args, or natural language (LLM) from day one?**

| # | Option |
|---|--------|
| A | **NL instruction** (rules-first, LLM fallback) |
| B | Structured CLI args / JSON only for MVP |
| C | A small charge DSL |

**Recommendation:** *Architected as hybrid, delivered as rules-first.* Ship the
deterministic rules/regex core + confirmation gate as **Phase 0** behind a stable
`Parser` interface; add the LLM as a re-validated fallback in **Phase 1**, driven
by observed failures, not speculation. (The user's original framing is NL, so the
interface must accept NL even if the LLM lands in Phase 1.)

---

## Q9 — PSP capabilities [P2] (external dependency)
**Does the chosen rail provide idempotency keys, signed webhooks, a sandbox, and
hosted-fields/tokenization?** Several controls are *inherited* rather than built.

**Recommendation:** choose a rail whose sandbox + idempotency + signed webhooks we
can inherit and wrap behind the Provider port; gate the live-flag flip on a
sandbox smoke test. *(Practice note: fully mocked until a rail is chosen.)*

---

## Q10 — Multi-tenancy & regulatory scope [P1]
**Single-merchant now vs per-merchant; which of PSD2/SCA, PCI, RBI
data-localization / DPDP apply?**

**Recommendation:** **Single-tenant MVP** with a `merchant_id` seam and
idempotency scoped per `(merchant, operation)`. Do **not** defer at-rest
encryption, retention/purge, and the split audit store — those are DPDP-relevant
and cheap now. Defer only the multi-tenant control plane.

---

## Resolution status

- **Resolved (2026-08-03):** Q1 → ADR-0001, Q2 → ADR-0002, Q3 → ADR-0003,
  Q8 → ADR-0004 (superseded by ADR-0006). Net effect: a **non-deployable practice
  build**, single-currency **AED** over a generic rail, **anonymous** create,
  **rules-first NL input** (LLM fallback deferred).
- **Still open:** Q4 (sync vs async collect), Q5 (failed terminal?), Q6 (amount
  model), Q7 (link lifecycle + how an anonymous creator revokes), Q9 (PSP — mocked),
  Q10 (tenancy/compliance — trivially single-tenant given anonymous create).

## Proposed order for the remaining

1. **Q7** first — anonymous create (ADR-0003) means revocation needs a decision now.
2. Then **Q4, Q5, Q6** — the collect/status and amount shape.
3. **Q9, Q10** collapse to "mocked / single-tenant" given the decisions above —
   confirm and close.

Once these are settled I'll do **one coherent propagation pass** through the spec +
blueprint files (the ADRs are the source of truth until then), and — per the
delivery flow — wait for the kanban board before any implementation branch.

Once these are settled I'll (a) write one ADR per resolved question, (b) update
the affected spec/blueprint files, and (c) — per the delivery flow — wait for you
to load the kanban board before any implementation branch is cut.
