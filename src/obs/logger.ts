/**
 * Structured JSON logging with secret/PII/token REDACTION, correlated by request_id
 * (M2). Sensitive keys never appear in plaintext in any shipped log line.
 */
export type LogFields = Record<string, unknown>;

const REDACT_KEYS = new Set([
  "token",
  "management_token",
  "alias",
  "payee_alias",
  "payee_name",
  "amount",
  "amount_minor",
  "purpose",
  "raw_input",
  "authorization",
  "terms_hash",
]);

export function redact(fields: LogFields): LogFields {
  const out: LogFields = {};
  for (const [k, v] of Object.entries(fields)) out[k] = REDACT_KEYS.has(k) ? "[redacted]" : v;
  return out;
}

export interface Logger {
  info(msg: string, fields?: LogFields): void;
  error(msg: string, fields?: LogFields): void;
  child(base: LogFields): Logger;
}

export function createLogger(sink: (line: string) => void = (l) => console.log(l), base: LogFields = {}): Logger {
  const emit = (level: string, msg: string, fields: LogFields) =>
    sink(JSON.stringify({ level, msg, ...redact({ ...base, ...fields }) }));
  return {
    info: (msg, fields = {}) => emit("info", msg, fields),
    error: (msg, fields = {}) => emit("error", msg, fields),
    child: (b) => createLogger(sink, { ...base, ...b }),
  };
}
