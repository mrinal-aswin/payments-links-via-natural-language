import type { ErrorCode } from "./errors";

/** Every stable error code carries an explicit `retryable` flag + HTTP status (spec/04). */
export interface ErrorMeta {
  retryable: boolean;
  httpStatus: number;
}

export const ERROR_TAXONOMY: Record<ErrorCode, ErrorMeta> = {
  invalid_request: { retryable: false, httpStatus: 400 },
  amount_nonpositive: { retryable: false, httpStatus: 400 },
  amount_exceeds_max: { retryable: false, httpStatus: 400 },
  amount_malformed: { retryable: false, httpStatus: 400 },
  currency_not_supported: { retryable: false, httpStatus: 400 },
  rail_currency_inadmissible: { retryable: false, httpStatus: 400 },
  payee_alias_invalid: { retryable: false, httpStatus: 400 },
  payee_alias_missing: { retryable: false, httpStatus: 400 },
  intent_not_found: { retryable: false, httpStatus: 404 },
  intent_expired: { retryable: false, httpStatus: 410 },
  terms_changed: { retryable: false, httpStatus: 409 },
  already_collected: { retryable: false, httpStatus: 409 },
  rail_timeout: { retryable: false, httpStatus: 202 }, // pending; NOT retryable here (never auto-retry)
  rate_limited: { retryable: true, httpStatus: 429 },
  unauthorized: { retryable: false, httpStatus: 401 },
  unknown_method: { retryable: false, httpStatus: 400 },
};

export function errorMeta(code: ErrorCode): ErrorMeta {
  return ERROR_TAXONOMY[code] ?? { retryable: false, httpStatus: 400 };
}
