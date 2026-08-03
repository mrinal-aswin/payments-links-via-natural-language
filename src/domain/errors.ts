/** Stable machine error codes with an explicit `retryable` flag (spec/04 taxonomy). */
export type ErrorCode =
  | "invalid_request"
  | "amount_nonpositive"
  | "amount_exceeds_max"
  | "amount_malformed"
  | "currency_not_supported"
  | "rail_currency_inadmissible"
  | "payee_alias_invalid"
  | "payee_alias_missing"
  | "intent_not_found"
  | "intent_expired"
  | "terms_changed"
  | "already_collected"
  | "rail_timeout"
  | "rate_limited"
  | "unauthorized"
  | "unknown_method";

export interface FieldError {
  field: string;
  code: ErrorCode;
  message: string;
}

/** Thrown by the pure validator; carries per-field errors. */
export class ValidationError extends Error {
  readonly code: ErrorCode = "invalid_request";
  readonly retryable = false;
  constructor(readonly fields: FieldError[]) {
    super(`validation failed: ${fields.map((f) => `${f.field}:${f.code}`).join(", ")}`);
    this.name = "ValidationError";
  }
}

/** Application/transport error with a stable code + retryable flag + HTTP status. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly retryable = false,
    readonly httpStatus = 400,
  ) {
    super(message);
    this.name = "AppError";
  }
}
