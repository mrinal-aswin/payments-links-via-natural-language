import type { ChargeRequest } from "../domain/types";

export type ParseDecision = "confirm" | "force_confirm";

export interface ParseFlag {
  code: string; // currency_assumed_aed | amount_large | amount_bare | alias_unverified
  field: string;
  note?: string;
}

export interface ParseReason {
  code: string;
  field: string;
  message: string;
}

export interface ParseSuccess {
  ok: true;
  decision: ParseDecision;
  charge: ChargeRequest;
  flags: ParseFlag[];
}

export interface ParseRefusal {
  ok: false;
  reasons: ParseReason[];
}

export type ParseResult = ParseSuccess | ParseRefusal;
