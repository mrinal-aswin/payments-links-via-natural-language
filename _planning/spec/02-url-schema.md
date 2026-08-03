# 02 — URL Schema & Link Model

This is the core design tension. Two forces are **independent** and must not be
conflated:

- **Integrity** — the payer must pay the *real* payee the *real* amount. Parameter
  tampering here is fraud, not a bug.
- **Confidentiality** — a payee alias is a financial identifier (often
  name/phone-bearing and bank-linkable); amount + purpose is sensitive spend data;
  the sharing channel (chat/SMS) is untrusted and actively crawls links for
  previews.

Signing a URL proves integrity but does **nothing** for confidentiality — the
fields still sit in the shared string. Only removing the data from the URL solves
the privacy hazard.

> Note: this is a practice, **non-deployable** build ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)).
> The collect rail is **fully mocked** behind a Provider port and must never touch
> a live rail. The URL/token design below is precisely the part that stays true
> when a real rail is eventually added.

## Options considered

### (c) Plain query params — REJECTED
`https://pay.example.com/p?payee=ranjit@upi&amount=500&currency=AED&name=Ranjit&note=design%20works`

- Zero integrity: anyone rewrites `amount=` or swaps `payee=` → payee-substitution
  fraud.
- Worst confidentiality: the raw payee alias + amount + purpose land in browser
  history, `Referer` headers, CDN/LB logs, and chat link-preview crawlers.
- Disqualifying for payments. Acceptable **only** inside the server's own generic
  collect call to the mocked Provider port at hand-off — never as the *shared* link.

### (a) Self-contained signed URL (fields + HMAC) — REJECTED as the shared link
`.../p?v=1&d=<base64url(payload)>&kid=1&s=<hmac>`

- Strong integrity (tamper invalidates the MAC); stateless; expiry via a signed
  `exp`; rotation via `kid`.
- **Does not solve privacy:** base64 is *encoding, not encryption* — the `d`
  segment decodes straight back to
  `{"payee":"ranjit@upi","amount_minor":50000,"currency":"AED",...}`. That one-line
  decode is the entire argument against it.
- No true revocation without a stateful denylist; can't edit an issued link;
  longer URLs (worse QR density). Adding AEAD encryption fixes confidentiality but
  grows URLs further and it's still unrevocable.
- **Keep in back pocket** only as an optional stateless/edge fallback tier — and
  if used, encrypt the payload (AES-GCM / XChaCha20-Poly1305), not just HMAC.

### (b) Server-stored payment-intent + opaque token — ADOPTED
`https://pay.example.com/i/7Gf3Qb9xK2mR4nT8vW1yZ`

The URL is a **lookup key only**. It carries no payee alias, no amount, no
currency, no purpose.

- **Best confidentiality:** a leak of the string (history, `Referer`, proxy log,
  unfurl cache) discloses only an opaque id.
- **Tamper-proof by construction:** no user-editable fields exist; a mutated token
  just 404s; amount/payee are authoritative server-side.
- **Real lifecycle:** server-enforced expiry, early revocation, single-use,
  status, audit, rate-limiting; short URLs (dense QR).
- Cost: needs backend state (one table + two endpoints) and that store becomes a
  concentrated financial-identifier honeypot → encrypt at rest, retention/purge.

## Decision (DECIDED)

**Adopt (b) as the default and only path.** One table + a create endpoint + a
resolve endpoint — genuinely small. The `/i/{token}` contract never changes as the
model grows (`schema_version` handles that), so it's a clean evolution base.

This is the **retained opaque server-stored intent + token** mechanism (the URL
carries zero payment data). It holds regardless of the surrounding MVP choices, and
it is the seam that survives when a real rail is attached later. Currency, alias
semantics, and the hand-off rail are fixed by
[ADR-0002](../decisions/0002-currency-aed-generic-rail.md): single-currency **AED**,
a **generic opaque payee alias** (not a rail-specific handle), and a single generic
assumed AED collect rail (`GENERIC_AED`) behind the Provider port.

### The load-bearing correction (from the adversarial review)

Opacity defeats **URL-string parsers, not link-followers**. A preview bot follows
the opaque link and scrapes the confirmation page. Therefore the **page** must
also leak nothing to an unauthenticated GET:

- generic `<title>`, **no** OpenGraph/Twitter tags, `noindex`
- `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, HTTPS/HSTS
- token redacted in access/error logs
- payee/amount/purpose load **client-side only after an explicit user gesture**
- **GET is strictly read-only/idempotent**; any consume/status change is a POST

## Token requirements

- **>=128-bit CSPRNG**, URL-safe; never sequential/guessable.
- Invalid / expired / revoked / missing → a **uniform generic 404** (no
  200/404/410 oracle that lets an attacker distinguish and harvest live intents).
- Rate-limit + alert on resolve failures.
- The token is a **bearer capability to VIEW**, never to move money (see
  [security](05-security-model.md); the payer-auth decision is
  [ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)).

## Worked example — `"Collect AED 500 from ranjith ... ranjit@upi for design works"`

Currency is **AED**; `ranjit@upi` is treated as an **opaque payee alias string**,
not a rail-specific handle. `AED 500 → amount_minor = 50000` (fils, ISO-4217
exponent 2, from `currency_metadata`).

0. **Parse & confirm** — the instruction is a **natural-language sentence** parsed by
   the deterministic rules-first parser into the typed `ChargeRequest`, then shown on
   the **mandatory re-validate & confirm** screen before anything is minted
   ([ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md), supersedes ADR-0004).
   No parsed instruction auto-mints a link; there is **no LLM** in the MVP — only the
   LLM fallback is deferred.
1. **Create** — anonymous (no merchant auth, **no `Authorization: Bearer`**;
   per-IP rate-limited and amount-capped per
   [ADR-0003](../decisions/0003-anonymous-create.md)). Stores an immutable row
   (`amount_minor=50000`, `currency=AED`, `payee_rail=GENERIC_AED`,
   `status=created`, `schema_version=1`, `expires_at=+24h`), mints the view token
   plus a **one-time `management_token`** for revocation, and returns:
   ```
   SHAREABLE URL:     https://pay.example.com/i/7Gf3Qb9xK2mR4nT8vW1yZ
   MANAGEMENT TOKEN:  <one-time revoke capability, shown once>
   ```
   No payee, no amount, no currency, no purpose in the URL. The path segment is the
   *only* variable.
2. **Payer opens** → `GET .../by-link/{token}` returns the generic leak-proof
   shell; details load client-side after an explicit gesture. The MVP has **no
   payer authentication** — that omission is exactly why the build is non-deployable
   ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)).
3. **Confirm & trigger** → explicit `POST .../{token}:collect` carrying the
   terms-hash, guarded by a server-derived idempotency key and an atomic
   single-use state transition (see [API contract](04-server-api-contract.md)).
   Single-use is enforced here, on the collect trigger.
4. **Generic collect hand-off**, performed server-side *only now*, against the
   **mocked Provider port** (the `GENERIC_AED` rail): the server issues a
   canonically-encoded collect for `amount_minor=50000` / `AED` to the opaque payee
   alias `ranjit@upi`. Validation is a **permissive alias pattern** (reject
   control/delimiter chars, no field injection) — **not** a rail-specific alias
   regex — and amounts stay integer minor units, never floats. Per
   [ADR-0005](../decisions/0005-remaining-mvp-defaults.md) this is **async
   request-to-pay**: the call records a `pending` `collection_attempt` and status
   resolves **poll-first** via a mock signed callback; the system never
   over-claims "paid". Because the rail is mocked, nothing settles — when a real
   rail is eventually chosen, only the Provider adapter changes and this URL/token
   contract does not.

On a terminal `failed`, retry mints a **new link** ([ADR-0005](../decisions/0005-remaining-mvp-defaults.md));
`:collect` stays a singleton method and the link stays single-use.
