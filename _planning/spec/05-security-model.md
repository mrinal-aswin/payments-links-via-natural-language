# 05 — Security Model

> **NON-DEPLOYABLE PRACTICE BUILD — MOCK RAIL ONLY.** This design has **no payer
> authentication** ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md))
> and **anonymous link creation** ([ADR-0003](../decisions/0003-anonymous-create.md)).
> It MUST NEVER touch a live payment rail. The rail is **fully mocked** behind a
> Provider port ([ADR-0005](../decisions/0005-remaining-mvp-defaults.md)); a
> **live-rail feature flag defaults off and must refuse to flip until payer auth
> exists** (that flip is the trigger to supersede ADR-0001). The loud
> non-deployable label — carried in the README and CLI — is the safety control
> that stands in for the missing auth: the insecure pattern cannot silently reach
> production because production is gated behind adding payer auth first.

Payments = high stakes. Both adversarial critiques of the core design returned
**"sound-with-fixes"** — the design holds only once the fixes below are folded in.
They are treated as **MVP baseline, not "production hardening."** One fix (payer
auth) is **deferred by explicit decision** and replaced by the non-deployable gate
above; the rest ship now because they are cheap and keep the mechanism honest.

## Threat model (stated explicitly)

- The shareable link travels an **untrusted channel** (WhatsApp/SMS) that actively
  crawls links for previews. Assume an attacker may possess the link, read a proxy
  log line, or receive a forward.
- **The link creator is also a potential attacker** — the dominant real-world abuse
  is legitimate-looking *scam links on your own trusted domain and TLS cert*, not
  token enumeration. With **anonymous create** ([ADR-0003](../decisions/0003-anonymous-create.md))
  there is no creator identity to trace, so this is the abuse vector that a future
  deployable build must re-close (authenticated create + velocity caps).
- The rail is **mocked** in the MVP and there is **no live rail**, so the
  money-loss branch of every threat below cannot fire in this build. The danger is
  therefore not immediate loss but that an insecure pattern is **invisible while
  mocked and bakes in to production**. The non-deployable gate exists precisely to
  stop that.

## The three load-bearing corrections

1. **Confidentiality via absence must extend to the page, not just the URL.**
   Opacity defeats URL-string parsers, not link-followers. Serve nothing sensitive
   to an unauthenticated GET (generic title, no OpenGraph/Twitter tags, `noindex`,
   `Referrer-Policy: no-referrer`, `Cache-Control: no-store`; details load only
   after an explicit user gesture). **Decided — retained regardless of practice
   framing.**
2. **Link possession ≠ authorization to move money — so the MVP moves no money.**
   In a *deployable* build this correction demands real payer-side auth at capture
   (OTP to a creator-supplied contact, or an authenticated wallet) independent of
   link possession ([Q1](07-open-questions.md#q1)). This MVP ships **no payer auth**
   ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)); the
   correction is honoured **by construction** — the rail is mocked, the collect
   demonstrates the mechanism only, and the live-rail flag stays off until payer
   auth exists. The mock is the *money movement*, never a stand-in for the
   *authentication*. Payer auth is the first item on the
   [required-before-deployment](#required-before-deployment) list.
3. **Freeze terms at presentation.** Server-side amount stops *client* tampering
   but not a *creator* re-pricing an in-flight request. Freeze
   `{amount, currency, payee}` at presentation, bind the payer's confirmation to a
   hash of them; any creator edit **voids the token** and forces a fresh
   view+authorize. **Decided — retained regardless.**

## MVP baseline controls (all non-negotiable)

> **NL input is parsed by a deterministic rules parser in the MVP**
> ([ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md)) and is treated as
> **data**: amount caps + currency/alias-shape allowlist + control/delimiter
> stripping apply **from Phase 0** (field-injection defense — the Hand-off row
> below is the load-bearing control, now also covering rules-extracted NL fields).
> There is **no LLM**, so there is **no prompt-injection surface yet**; that risk
> arrives only with the Phase 1 LLM fallback.

| Area | Control |
|------|---------|
| Token | ≥128-bit CSPRNG, URL-safe; **uniform generic 404** for invalid/expired/revoked/missing (no differential oracle); rate-limit + alert on resolve failures |
| Page/GET | Nothing sensitive to an unauthenticated GET (see #1); HTTPS/HSTS; token redacted in logs; **GET read-only/idempotent**, all consumption is an explicit POST |
| Create | **Anonymous** ([ADR-0003](../decisions/0003-anonymous-create.md)) — no `Authorization: Bearer`, `merchant_id` is a nullable/`anonymous` seam; **per-IP rate limit + amount caps** (identity-free abuse controls); validate amount/currency/**payee alias** + rail↔currency admissibility; confirmation UI shows payee+amount for human verification (opacity otherwise strengthens phishing) |
| Exactly-once | Atomic single-use transition (conditional UPDATE / DB unique constraint) on the **collect trigger**; expiry enforced *inside* the capture transaction; **server-derived** idempotency key bound to token+terms; transactional outbox |
| Terms integrity | Frozen at presentation, confirmation hash-bound (#3) |
| Data at rest | Encrypt sensitive columns + retention/**automatic purge** of expired intents (the store is a concentrated financial-identifier honeypot). **Retained as recommended** ([ADR-0005](../decisions/0005-remaining-mvp-defaults.md)); **may be simplified for a pure practice run, but the seam stays** |
| Audit | **Split store** — a non-PII, tamper-evident hash-chained ledger `{request_id, amount, currency, result, correlation_id, timestamp}` + a separately-encrypted, **crypto-shreddable** PII payload `{instrument_fingerprint, ip, user_agent}` keyed by `request_id`; kept out of log shipping. Audit record written **before** the irreversible action |
| Abuse (identity-free) | **Per-IP rate limiting** on create + **amount caps** + uniform-404 token hygiene; **revocation via the one-time `management_token`** returned at creation. Per-merchant velocity caps are **moot without a merchant** and defer to the deployable build |
| Capture authority | Capture state advanced **only** by a server/Provider authority — never a client redirect (modelled as an unforgeable signed/internal callback against the **mocked** Provider); collect is **async request-to-pay**, resolved **poll-first**, and never over-claims "paid" ([ADR-0005](../decisions/0005-remaining-mvp-defaults.md)) |
| Hand-off | **Generic server-performed collect** against the mocked Provider — there is **no client-side deep link / redirect scheme**. Strict allowlist validation of the **payee alias** at create (permissive alias pattern, single `@`, reject control/delimiter chars) **and** canonical encoding at hand-off; money as **integer minor units (fils, AED, ISO-4217 exponent 2)** rendered via the currency-metadata exponent; never 302 to an unvalidated scheme |

## Required before deployment

These are the controls that gate flipping the live-rail flag on. Until every one
exists, the build stays **non-deployable** ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)).

- **Payer authentication at capture** — real proof independent of link possession
  (OTP to a creator-supplied contact, or an authenticated wallet). This is the
  correction #2 debt and the **first** thing that must land ([Q1](07-open-questions.md#q1)).
- **Authenticated create** — supersede anonymous create ([ADR-0003](../decisions/0003-anonymous-create.md))
  with merchant identity, restoring **per-merchant velocity caps** and a
  creator-owned revocation path alongside the `management_token`.
- **Signed webhooks + independent Provider/PSP reconciliation** before any "paid"
  state is trusted.
- **KMS-managed keys** for a signed *internal* service-to-service envelope (the
  hybrid: opaque public link + short-lived signed internal token, keys never
  reaching the browser).
- **SCA/3DS** where regulation applies + hosted-fields tokenization to keep PAN out
  of PCI scope.
- **Creator KYC risk tiering** + payout holds/clawback.
- **Anomaly/velocity detection** (card-testing defense) + WAF/CAPTCHA step-up.

## Reusable concepts applied

`Confidentiality via absence` · `Capability URL / bearer-link containment` ·
`Two-layer exactly-once` · `Transactional outbox` ·
`Store the audit record before the irreversible action` · `Crypto-shredding for
erasure` · `Enumeration resistance via high entropy + uniform errors` ·
`Prefetch-safe reads` · `Human review gate before an irreversible action`. Several
of these are candidates to graduate into the vault's concept library.
