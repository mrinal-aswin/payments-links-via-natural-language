# UI — Screens & Flows

Two flows, one design system. Every screen maps to existing API endpoints; the UI adds
no new authority.

## A. Author flow (create + share a collect link)

### A1. New request (the hero)
- Full-width **NL instruction field**: placeholder
  *"Collect AED 500 from ranjith, whose Id is ranjit@upi for design works"*.
- **Parse** button → calls the parser (client-side `Parser.parse`, or a small
  `POST /parse` endpoint — see architecture). Shows the review card below. No side effect.
- Gradient hero background; example chips users can tap to prefill.

### A2. Review & confirm (the confirm gate)
- **Review card**: `AmountDisplay`, payee alias + name, purpose, expiry — the resolved
  `ChargeRequest`. Editable fields for correction (re-validates).
- **FlagChips** for every parser flag (defaulted currency, large/ambiguous amount,
  unverified alias). Force-confirm state **disables one-click create** and requires an
  explicit checkbox/interaction (ADR-0006). Refusals show reasons, not a broken create.
- **Create link** = the `--confirm` gate → `POST /v1/payment-intents`.

### A3. Link created
- **CopyField** with the opaque link (`/i/{token}`) + **Copy** + **Share** (WhatsApp/
  native) + **QR code**. Expiry countdown.
- **Management token**: shown **once** in a warning card ("save this to cancel/revoke;
  we won't show it again"), copy-only, never persisted by the UI.
- Actions: **Cancel** (pre-collect) / **Revoke link** → the management-token endpoints.

### A4. Status / dashboard (optional in M4)
- List of this session's created intents (kept client-side / by id) with `StatusBadge`,
  polling `GET /v1/payment-intents/:id`. Manage (cancel/revoke) per row.

## B. Payer flow (open link → review → pay) — LEAK-PROOF

### B1. Landing `/i/:token` (generic shell)
- Server returns a **generic** page (no amount/payee, `noindex`, `no-referrer`,
  `no-store`, no OG tags). UI shows a neutral "You've received a payment request" card
  and a **"Review details"** primary button. **Nothing sensitive is rendered yet.**
- Invalid/expired/revoked → **uniform 404** page (no existence oracle).

### B2. Review (after the gesture)
- The button fires `POST .../details` → reveal `AmountDisplay`, **masked** payee
  (`ra***upi`), purpose, and the `terms_hash`. A **Stepper** shows Review → Confirm → Done.
- **Confirm & pay** button (frozen terms; the `confirm_terms_hash` is what was shown).

### B3. Payer auth (only when enabled — ADR-0007)
- If the API requires payer auth, an **OTP step**: `auth/start` → code entry →
  `auth/verify` → session, then collect with the session header. Hidden in the M1 build.

### B4. Processing & result
- `POST .../collect` → **pending** state (spinner + "we're requesting the payment").
- **Poll** `GET /v1/payment-intents/:id` → `succeeded` (success screen, check animation)
  or stays `pending` (never over-claims "paid"), or `failed`/`terms_changed` (clear error).

## Shared states
Loading skeletons, empty states, inline error toasts, offline/retry, and a theme toggle
in the header on every screen.
