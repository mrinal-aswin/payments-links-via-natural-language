/** The rails the registry knows. The MVP wires exactly one; adding a rail is data. */
export const RAILS = ["GENERIC_AED"] as const;
export type Rail = (typeof RAILS)[number];

/** Opaque payee handle — `alias` is a generic string, never a rail address. */
export interface PayeeIdentifier {
  rail: Rail;
  alias: string;
  name?: string;
}

/**
 * The typed contract produced by `validate()` and consumed identically by the
 * create endpoint and by `Parser.parse`. No second schema exists.
 */
export interface ChargeRequest {
  amountMinor: number;
  currency: string;
  payee: PayeeIdentifier;
  purpose?: string;
  expiresIn: number; // seconds
}

export type IntentStatus =
  | "created"
  | "link_opened"
  | "collecting"
  | "succeeded"
  | "failed"
  | "expired"
  | "canceled";

export const TERMINAL_STATUSES: ReadonlySet<IntentStatus> = new Set<IntentStatus>([
  "succeeded",
  "failed",
  "expired",
  "canceled",
]);
