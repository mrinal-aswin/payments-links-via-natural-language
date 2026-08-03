import type { IntentStatus } from "./types";

/**
 * Legal intent transitions (spec/06 state machine). Terminal states have no exits.
 * `:collect` is legal from `created | link_opened` (a payer may collect without a
 * prior GET), enforced atomically in the store. Expiry is a guarded transition.
 */
const LEGAL: Record<IntentStatus, IntentStatus[]> = {
  created: ["link_opened", "collecting", "canceled", "expired"],
  link_opened: ["collecting", "canceled", "expired"],
  collecting: ["succeeded", "failed", "expired"],
  succeeded: [],
  failed: [],
  expired: [],
  canceled: [],
};

export function canTransition(from: IntentStatus, to: IntentStatus): boolean {
  return LEGAL[from]?.includes(to) ?? false;
}

export function assertTransition(from: IntentStatus, to: IntentStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`illegal state transition: ${from} -> ${to}`);
  }
}
