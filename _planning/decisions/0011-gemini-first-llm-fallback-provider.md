# ADR-0011: Gemini is the first real LLM fallback provider (behind the ModelClient port)

- **Status:** Accepted (completes the M2 LLM-fallback story; builds on ADR-0006)
- **Date:** 2026-08-03
- **Deciders:** user, Claude

## Context

ADR-0006 made the deterministic rules parser the MVP front-end and deferred the LLM to a
**fallback** behind the `ModelClient` port (`src/parser/model-client.ts`), invoked by
`parseWithFallback` only on a *fillable gap*. Until now only `StubModelClient` existed and
the server `/parse` route called rules-only `parse()`, so no real model was ever reachable.
The user supplied a **Gemini** API key and asked to wire a real provider.

## Decision

Implement **`GeminiModelClient`** (`src/parser/gemini-client.ts`) as the first concrete
`ModelClient`, and select it via a provider-agnostic factory `createModelClient()`
(`src/parser/model-factory.ts`) that the server injects as `Deps.model`. `/parse` now calls
`parseWithFallback(text, deps.model)`.

- **Wire format:** the native `POST /v1beta/models/{model}:generateContent` endpoint with
  `generationConfig.responseMimeType: "application/json"` + a `responseSchema` (OpenAPI-subset,
  UPPERCASE types). Response JSON is read from `candidates[0].content.parts[0].text`.
- **Auth:** the key travels in the **`x-goog-api-key` header, never the URL** (project rule #1
  — no secrets in query strings).
- **No SDK dependency:** global `fetch` (Node >=22.5), `AbortController` timeout.
- **Config:** `MODEL_API_KEY` is the single, provider-agnostic gate (empty/unset ⇒ disabled ⇒
  rules-only). `MODEL_PROVIDER` defaults to `gemini`; `MODEL_ID` defaults to `gemini-2.5-flash`.

## Rationale

The native `generateContent` contract was verified verbatim and is the lowest-risk, best-documented
surface; a newer "Interactions API" exists but swapping surfaces is a **data change behind the
port**, not a rewrite. Gemini flash is fast/cheap and adequate — and irrelevant to correctness,
because the model is only ever a *fill* for a missing field.

## Consequences

- **All Phase-0 safety invariants hold unchanged:** rules win on amount/currency/alias (the model
  may only fill a MISSING field), output is always re-validated by `validate()`, and the LLM path
  **always force-confirms**. The provider cannot move money or override a structural field.
- **Fail-safe by construction:** ANY model error (network, timeout, non-2xx, malformed body,
  safety block, junk fields) resolves to `null`, degrading to a deterministic rules refusal — the
  core never crashes on a bad/absent model.
- **Privacy trade-off (documented, opt-in):** when enabled, the raw NL instruction — which may
  contain amount, payee alias, name, and purpose — is sent to Google. This is inherent to LLM
  extraction and is **off by default**; the boot log announces it loudly when on. The opaque-token
  URL invariant is untouched (this is a server-side call, nothing enters a shareable URL).
- **Testing:** unit tests stub `fetch` and assert on observable effects + request shape (incl.
  no-key-in-URL); the nightly golden suite (`RUN_GOLDEN=1` + `MODEL_API_KEY`) constructs the real
  client. The PR gate stays deterministic and token-free.
- **Still non-deployable:** the live rail remains off by construction (ADR-0001/0009); this ADR
  changes only the parse front-end, not the rail.
