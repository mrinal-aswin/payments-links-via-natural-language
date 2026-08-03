# Blueprint — Delivery Phases

> Reflects ADRs [0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)-[0006](../decisions/0006-rules-first-nl-parser-is-mvp.md).
> Phase N maps to milestone **M(N+1)** on the board.

Three phases, each a shippable/demoable vertical slice. The mechanism-level safety
is held to the **full bar from Phase 0** even though the rail is mocked — so a
future deployable build is an extension, not a rewrite.

## Phase 0 → Milestone M1 — Walking skeleton (practice MVP, mocked rail, dry-run default)

**Goal:** prove the full path natural-language→rules-parse→validate→store→link→resolve→collect
end-to-end, both risky seams (Provider rail; the future model client) injectable
and stubbed/mocked, mechanism safety at full bar. The build is **non-deployable**.

- Domain schema + `Money` (AED, integer fils) + pure `validate()` (amount>0, alias
  pattern, rail↔currency admissibility)
- **Rules-first NL parser** behind a stable `Parser.parse()` interface — deterministic
  extraction (amount tokenizer, currency keyword map, permissive alias matcher, keyword
  segmenter), no LLM
- Amount-normalization module (AED formats: `AED 500`, `1,50,000`, `1.5k`, `1500/-`)
  with a golden test per format
- Input-safety caps + injection controls (NL treated as data)
- Immutable `payment_intent` + `collection_attempt` ledger + `state_transition`;
  SQLite behind the store port; migrations from day one
- ≥128-bit CSPRNG token + link builder (URL carries zero payment data)
- **Create — anonymous** ([ADR-0003](../decisions/0003-anonymous-create.md)):
  idempotent, returns token + one-time `management_token`; per-IP rate limit + amount caps
- Leak-proof read-only/idempotent `GET /by-link/{token}` (generic page, no OG tags,
  `noindex`, `no-referrer`, `no-store`, uniform 404)
- Collect trigger — **async request-to-pay** against the **mocked** Provider;
  two-layer idempotency (server-derived key replay + atomic conditional transition)
  + transactional outbox; terms frozen + hash-bound; expiry enforced inside the txn
- Status — **poll-first**; never over-claims "paid"
- Revocation + lifecycle — single-use, 24h default TTL, revoke via `management_token`
- **Non-deployable guard** — live-rail feature flag defaults **off** and refuses to
  flip without payer auth; loud banner in README + CLI
- CLI author flow — dry-run prints the parsed request + built URL; create/collect
  require `--confirm`
- Test harness — deterministic parser/validator unit tests (incl. rules-extraction
  golden tests + NL-injection tests) + collect against a local
  fake Provider (exactly-once, no-retry-on-timeout, leak-proof page, non-deployable
  guard, money property tests)
- At-rest encryption of sensitive columns + split audit store *(retained; may be
  simplified for pure practice, but the seams stay)*

## Phase 1 → Milestone M2 — Hardening + LLM fallback

**Goal:** make the common case robust and failures safe; add the **LLM fallback**
behind the same `Parser.parse()` seam (the headline NL feature already shipped in
Phase 0 via rules), driven by observed failures.

- **NL parser LLM fallback** — always re-validated; regex/raw-span wins any
  structural-field disagreement; stub-the-model tests
- Idempotency + double-charge guard proven under concurrent same-token/different-key retries
- Structured logging with secret/PII + token redaction; error taxonomy with a `retryable` flag
- Config/secret from env with the empty-string-vs-unset guard
- Nightly golden contract suite vs the real model, marker-gated (never flakes the PR gate)

## Phase 2 → Milestone M3 — Deployable / Production

**Goal:** make it deployable. This phase supersedes ADR-0001 and ADR-0003 and wires
a real rail.

- **Payer authentication at capture** (supersedes [ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)) — the deployability gate
- **Authenticated merchant create** (supersedes [ADR-0003](../decisions/0003-anonymous-create.md)); per-merchant velocity caps
- Real rail behind a **live-provider feature flag**; Provider adapter; sandbox smoke test gates the flip; rollback = flip to mock
- Audit ledger write **before** the irreversible collect (non-fatal to success, but blocks an unaudited collect)
- Signed webhooks (HMAC, 5-min tolerance) + independent reconciliation before any "paid" is trusted; poll remains the fallback
- Hybrid link model: opaque public link + short-lived KMS-signed internal envelope
- Retention + automatic purge of expired intents; DPDP erasure via crypto-shredding
- Merchant KYC risk tiering, payout holds/clawback; velocity/anomaly detection + WAF/step-up
- Compliance: SCA/3DS where applicable; hosted-fields tokenization (PAN out of PCI scope)
- Observability metrics + alerts (parse success, collect success/decline, latency); tracing; provider circuit breaker
- CI: fast deterministic PR gate; nightly contract job; artifacts on non-tag builds; `paths-ignore` docs; runbook + PR template enforcing the DoD

## Phase 3 → Milestone M4 — Web UI (Nomod-inspired theme)

**Goal:** a polished web client for both flows, themed in a Nomod-inspired blue-gradient
fintech style, that consumes the existing API without weakening the security model. See
[`../ui/`](../ui/README.md).

- Vite + React + TS + Tailwind scaffold; design tokens (light/dark) + base component kit
- **Author flow:** NL input → confirm gate UI (force-confirm flags block one-click) →
  create → link-created (copy/QR/WhatsApp share, one-time management token) → cancel/revoke
- **Payer flow (leak-proof):** generic landing shell (noindex/no-referrer/no-store, no
  sensitive data) → "Review details" gesture (`POST /details`) → confirm & pay → poll
  status; uniform 404; OTP step when payer auth is enabled
- Accessibility (WCAG AA), responsive/mobile, loading/empty/error states
- Component tests (Vitest + Testing Library) + Playwright e2e for both flows; CI `web` job
- Non-deployable practice build (mock rail), like every other phase

## Phase 4 → Milestone M5 — UI re-theme (Stripe-inspired "Stripi")

**Goal:** re-skin the M4 web UI to the Stripi design language (root
[`DESIGN.md`](../../DESIGN.md), [ADR-0010](../decisions/0010-adopt-stripi-design-language.md)).
A token + type change, not a re-architecture — flows, components, and API integration stay.

- Token overhaul: indigo primary, deep-navy ink, cream/canvas surfaces, gradient-mesh
  utility; Inter-300 + `ss01` global + `tnum` on money; pill buttons; sm-radius inputs
- Apply across author + payer + dashboard; dark-navy app shell for payer/status frames;
  featured-tier / dashboard-mockup navy panels; cream-band interlude
- Accessibility re-check (indigo/navy contrast AA); update component tests + the mockup artifact
- Non-deployable practice build, like every other phase

## Dependency notes

- **Deployability is a Phase 2 concern**, not Phase 0: payer auth ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md))
  and authenticated create ([ADR-0003](../decisions/0003-anonymous-create.md)) are the gates.
- **Deterministic NL is Phase 0; the LLM fallback is Phase 1**
  ([ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md), supersedes ADR-0004):
  the `Parser.parse()` interface exists from Phase 0 and runs the rules NL parser;
  the model lands in Phase 1.
- Rail/currency is settled: single-currency **AED** over a generic mocked rail
  ([ADR-0002](../decisions/0002-currency-aed-generic-rail.md)).
- Delivery flow: every issue → branch `<n>-<slug>` → PR `Closes #n` → review → merge.
  Never commit to `main`.
