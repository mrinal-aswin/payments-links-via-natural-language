import { newId } from "../util/ids";
import type { Provider, CollectRequest, CollectResult } from "./provider";

/**
 * The "real" rail for M3 — a SANDBOX stand-in (no real PSP, no real money). Settlement
 * arrives asynchronously via an HMAC-signed webhook (see webhook.ts), not via poll, so
 * `status()` stays pending; poll remains the fallback. Rail-side idempotent by key.
 */
export class SandboxProvider implements Provider {
  private refByKey = new Map<string, string>();
  private hits = 0;

  async collect(req: CollectRequest): Promise<CollectResult> {
    const existing = this.refByKey.get(req.idempotencyKey);
    if (existing) return { providerRef: existing, status: "pending" };
    this.hits += 1;
    const ref = newId("sbx");
    this.refByKey.set(req.idempotencyKey, ref);
    return { providerRef: ref, status: "pending" };
  }

  status(_providerRef: string): "pending" | "succeeded" | "failed" {
    return "pending"; // authoritative settlement comes via the signed webhook
  }

  hitCount(): number {
    return this.hits;
  }
}
