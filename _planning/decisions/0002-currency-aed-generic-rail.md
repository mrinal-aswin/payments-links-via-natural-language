# ADR-0002: Currency is AED; payee identifier is a generic (non-UPI) handle

- **Status:** Accepted
- **Date:** 2026-08-03
- **Resolves:** Q2 (`../spec/07-open-questions.md#q2`)
- **Deciders:** user, Claude

## Context

The brief's example ("Collect AED 500 from ranjith, whose Id is ranjit@upi")
contains a contradiction: a UPI VPA settles INR only, so an AED collect via UPI is
uncollectable. Q2 asked how to resolve it.

## Decision

**Go with AED.** The utility is **not UPI-specific**. The payee identifier is a
**generic handle** ("generic and specific to AED"), and `ranjit@upi`-style
`name@domain` strings are treated as **opaque aliases**, not UPI VPAs. The MVP is
**single-currency AED** over one **generic assumed AED collect rail**, with the
rail/currency registry seam kept so other rails/currencies remain a data change.

## Rationale

Choosing AED as the money and dropping UPI semantics removes the contradiction
cleanly and matches the user's intent. Keeping the identifier generic avoids baking
a rail-specific validator (VPA regex) into a utility the user wants rail-agnostic.
The registry seam means this is not a dead end.

## Consequences

- **Money:** `AED 500 → amount_minor = 50000` (fils, ISO-4217 exponent 2, from
  `currency_metadata`). No floats, no hardcoded `/100`.
- **Domain model:** `payee_rail` defaults to a generic rail (e.g. `GENERIC_AED`);
  `PayeeIdentifier` validation is a permissive **alias** pattern, not a VPA regex.
- **Worked examples** in `02-url-schema.md`, `04-server-api-contract.md`,
  `06-domain-model.md` change from INR/`upi://` to AED + a generic hand-off; the
  `upi://pay?...` deep link is dropped in favour of a generic collect hand-off the
  assumed server performs.
- **Assumption to confirm:** the sample identifier stays `ranjit@upi` as an opaque
  alias string. If you want a different sample handle format, say so and I'll adjust.
