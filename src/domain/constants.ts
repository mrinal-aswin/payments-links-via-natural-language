/**
 * Shared money/limits constants — the SINGLE SOURCE OF TRUTH imported by BOTH the
 * NL parser and the create endpoint (ADR-0006 "Hardening decisions"). Tunable
 * practice-build defaults; all amounts are exact integer minor units (fils),
 * never floats, and stay well under Number.MAX_SAFE_INTEGER.
 */

export const DEFAULT_CURRENCY = "AED";
export const DEFAULT_RAIL = "GENERIC_AED";
export const DEFAULT_EXPIRES_IN = 86_400; // 24h, in seconds

// --- Amount tiers (integer minor units) -----------------------------------------
/** Structural overflow guard (1e15 < 2^53): above this is malformed -> reject. */
export const AMOUNT_MINOR_MAX_ABS = 1_000_000_000_000_000;
/** Business hard ceiling (AED 1,000,000.00). Above -> REFUSE. Re-applied at create. */
export const HARD_MAX_MINOR = 100_000_000;
/** Large-amount band (AED 10,000.00). At/above -> force interactive confirmation. */
export const LARGE_AMOUNT_CONFIRM_MINOR = 1_000_000;

// --- Handle (opaque alias) + free-text discipline -------------------------------
export const ALIAS_MIN_LEN = 3;
export const ALIAS_MAX_LEN = 64;
export const NAME_MAX_LEN = 64;
export const PURPOSE_MAX_LEN = 50;
export const MAX_INPUT_CHARS = 280;
export const PHONE_ALIAS_MIN_DIGITS = 7;

/**
 * Canonical permissive alias pattern (ADR-0006): starts alphanumeric, body of
 * `[A-Za-z0-9._+-]`, AT MOST ONE `@`, no whitespace/control/delimiters, `%` EXCLUDED.
 * The alias is an OPAQUE handle string — never parsed as a rail address.
 */
export const ALIAS_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9._+-]*(?:@[A-Za-z0-9._+-]+)?)$/;

/**
 * Bidi-override (U+202A-202E, U+2066-2069) + zero-width (U+200B-200D, U+FEFF)
 * codepoints — rejected inside alias spans (ADR-0006 Unicode discipline). Built
 * from an escaped string so the SOURCE stays pure ASCII (no invisible bytes).
 */
export const FORBIDDEN_ALIAS_CODEPOINTS = new RegExp(
  "[\\u202A-\\u202E\\u2066-\\u2069\\u200B-\\u200D\\uFEFF]",
);

/** C0/C1 control chars — stripped from free-form name/purpose, rejected in structural spans. */
export const CONTROL_CHARS = new RegExp("[\\u0000-\\u001F\\u007F-\\u009F]", "g");
