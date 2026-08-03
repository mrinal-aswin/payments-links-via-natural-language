import { newId } from "../util/ids";

/** The rail Provider PORT. The MVP wires only a MOCK; a real rail is deferred (M3). */
export interface CollectRequest {
  intentId: string;
  amountMinor: number;
  currency: string;
  rail: string;
  idempotencyKey: string;
}

export interface CollectResult {
  providerRef: string;
  status: "pending"; // async request-to-pay; never "paid" at dispatch
}

export interface Provider {
  collect(req: CollectRequest): Promise<CollectResult>;
  status(providerRef: string): "pending" | "succeeded" | "failed";
}

/**
 * Mocked GENERIC_AED provider. Rail-side idempotent by key (a retry returns the same
 * ref and does NOT count as a new hit). `settle()` simulates the internal signed
 * callback; `status()` is what the poll-first reconcile reads. `failMode:"timeout"`
 * makes collect() throw so we can prove: timeout -> pending, never failed, never retried.
 */
export class MockProvider implements Provider {
  private refByKey = new Map<string, string>();
  private settled = new Map<string, "succeeded" | "failed">();
  private hits = 0;

  constructor(private failMode: "none" | "timeout" = "none") {}

  async collect(req: CollectRequest): Promise<CollectResult> {
    if (this.failMode === "timeout") throw new Error("rail_timeout");
    const existing = this.refByKey.get(req.idempotencyKey);
    if (existing) return { providerRef: existing, status: "pending" };
    this.hits += 1;
    const ref = newId("rail");
    this.refByKey.set(req.idempotencyKey, ref);
    return { providerRef: ref, status: "pending" };
  }

  status(providerRef: string): "pending" | "succeeded" | "failed" {
    return this.settled.get(providerRef) ?? "pending";
  }

  /** Test/demo hook: simulate the rail's async settlement callback. */
  settle(providerRef: string, status: "succeeded" | "failed" = "succeeded"): void {
    this.settled.set(providerRef, status);
  }

  /** Settle every dispatched attempt (demo/test convenience). */
  settleAll(status: "succeeded" | "failed" = "succeeded"): void {
    for (const ref of this.refByKey.values()) this.settled.set(ref, status);
  }

  hitCount(): number {
    return this.hits;
  }
}
