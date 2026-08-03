# 00 — Overview

> **Status: DECIDED.** The ten brainstorm questions are resolved by ADRs
> [0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)–[0006](../decisions/0006-rules-first-nl-parser-is-mvp.md)
> (see the [decisions index](../decisions/README.md)). This document now states the
> settled shape of the MVP; design rationale and rejected options are kept as
> context, not as live options.
> [ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md) supersedes ADR-0004 —
> the rules-first NL parser is the MVP front-end.

> **NON-DEPLOYABLE / MOCK-RAIL ONLY.** This is a **practice build**. It has **no
> payer authentication** ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md))
> and is therefore **forbidden from touching a live payment rail**. The rail is a
> **mocked generic AED collect provider** behind a Provider port — the collect
> demonstrates the mechanism, it does not move real money. A live-rail feature flag
> defaults **off** and must not flip until payer auth exists. The README and CLI
> carry the same banner.

## In one line

Turn a **natural-language collect instruction** (parsed by a deterministic
rules-first parser) into a **shareable payment-collect link** that, when opened and
confirmed by the payer, triggers an **async collect** (pull / request-to-pay)
side-effect against a **mocked** generic AED rail.

```
Input (MVP: NATURAL LANGUAGE parsed by deterministic RULES — ADR-0006;
       the LLM fallback is the DEFERRED part):
  "Collect AED 500 from ranjith at ranjit@upi for design works"
        │
        ▼  rules parser extracts the typed ChargeRequest (parser OUTPUT):
  { payee_alias: "ranjit@upi",   # opaque alias STRING — NOT a UPI VPA
    payee_name:  "ranjith",
    amount_minor: 50000,          # "AED 500.00" — fils, ISO-4217 exponent 2
    currency:     "AED",
    payee_rail:   "GENERIC_AED",  # single generic assumed AED collect rail
    purpose:      "design works" }
        │
        ▼  rules-parse + validate deterministically + MANDATORY human re-validate & confirm
        │
        ▼  create immutable payment_intent — ANONYMOUS (no merchant auth, ADR-0003)
        │  returns: opaque token  +  one-time management_token (for revocation)
Shareable: https://pay.example.com/i/7Gf3Qb9xK2mR4nT8vW1yZ   ← carries NO payee/amount/purpose
        │
        ▼  payer opens the leak-proof page → confirms (POST)
        │  NOTE: NO payer auth in the MVP → this is exactly why the build is NON-DEPLOYABLE
        │
        ▼  server triggers an ASYNC collect exactly-once against the MOCKED GENERIC_AED rail
           records a "pending" collection_attempt; status resolves POLL-first
           (mock/internal signed callback) — never over-claims "paid"
```

## Where the risk actually lives

Every design choice in this spec serves one of three concentrated risks:

1. **The instruction is the origin of the amount and payee.** In the MVP the input
   is a natural-language instruction parsed by a **deterministic rules parser**;
   extraction is fallible, so it is gated by a **mandatory human re-validate +
   confirm** before anything is minted. When the **LLM fallback** lands later
   ([ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md)), the front-end
   also becomes nondeterministic; the same gate already stands in front of it.
   (Never let a parse auto-move money.)
2. **Confidentiality of a financial identifier.** The payee alias can carry a
   person's name; amount+purpose is sensitive; the sharing channel (WhatsApp/SMS)
   is untrusted and *crawls links for previews*. → Keep sensitive data out of the
   URL **and** out of what an unauthenticated GET serves.
3. **The collect side-effect is (in a real build) irreversible money movement.** →
   Exactly-once (two-layer idempotency + atomic state guard), audited before the
   fact. The authorization that *should* gate it — an **authenticated payer
   action** rather than mere link possession — is **deferred**
   ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)); its
   absence is exactly why the rail stays **mocked** and the MVP is
   **non-deployable**.

## The single most important correction from the design review

The intuitive story — *"opaque token ⇒ privacy solved, tamper-proof, and link
possession is fine because the rail is mocked"* — is **false** against the stated
threat model. The adversarial pass forced three corrections that are baked into the
security posture:

- Opacity defeats **URL-string parsers, not link-followers**. Preview/safe-link
  bots follow the link and scrape the page, so the *page* must also leak nothing
  (generic title, no OpenGraph/Twitter tags, `noindex`, `Referrer-Policy:
  no-referrer`, `Cache-Control: no-store`).
- View/authorize split is theatre if the same anonymous link-holder can reach both.
  **Real payer auth at capture is DEFERRED, not solved**
  ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)): the MVP
  ships without it and is **non-deployable** as a direct consequence. In any
  deployable build, payer auth here is mandatory and is the trigger to supersede
  that ADR and allow a live rail.
- Server-side amount stops *client* tampering but not a re-price of an *in-flight*
  request → **freeze terms at presentation**, bind confirmation to a hash. The
  amount is **fixed at creation and immutable after presentation**
  ([ADR-0005](../decisions/0005-remaining-mvp-defaults.md)).

## Scope

- **Goals:** a testable vertical slice per phase; **rules-first deterministic NL
  parsing** as the MVP front-end behind `Parser.parse(input)`, with only the
  **LLM fallback deferred**
  ([ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md)); the payment
  rail behind an **injectable Provider port** so the whole pipeline runs at **zero
  tokens and zero real charges** (mocked rail); **single-currency AED** with the
  **rail/currency registry seam** kept so more rails/currencies are a *data change*
  ([ADR-0002](../decisions/0002-currency-aed-generic-rail.md)); **anonymous create**
  with revocation via a one-time management token
  ([ADR-0003](../decisions/0003-anonymous-create.md)); **async request-to-pay
  collect** ([ADR-0005](../decisions/0005-remaining-mvp-defaults.md)).
- **Non-goals (MVP):** being a PSP/ledger; handling card/PAN data;
  refunds/reversals/partial capture; multi-currency FX; batch/multi-payee
  instructions; a polished authoring UI; **any LLM in the pipeline / the NL LLM
  fallback** (deferred — no `ModelClient` wiring in Phase 0); the deterministic
  rules NL parser itself IS in the MVP; **payer
  authentication** (deferred — its absence is what makes the build non-deployable);
  **merchant authentication** (create is anonymous); **touching a live payment
  rail** (the rail is mocked).

## Read next

- [01 — Problem & goals](01-problem-and-goals.md)
- [02 — URL schema & link model](02-url-schema.md) (the core tension)
- [Decisions (ADRs 0001–0006)](../decisions/README.md) ← **the settled choices**
- [07 — Open questions](07-open-questions.md) (all resolved; kept as the audit trail)
