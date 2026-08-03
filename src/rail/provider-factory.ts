import type { Provider } from "./provider";
import { MockProvider } from "./provider";
import { SandboxProvider } from "./sandbox-provider";

/** A trial collect proves the provider is reachable before we enable it. */
export async function smokeTest(provider: Provider): Promise<boolean> {
  try {
    await provider.collect({ intentId: "smoke", amountMinor: 1, currency: "AED", rail: "GENERIC_AED", idempotencyKey: "smoke" });
    return true;
  } catch {
    return false;
  }
}

/**
 * Choose the provider (ADR-0009): the real (sandbox) rail only when the live flag is on
 * AND the smoke test passed; otherwise the mock — which is also the one-flag ROLLBACK.
 */
export function selectProvider(opts: { liveRail: boolean; smokeOk: boolean }): Provider {
  if (opts.liveRail && opts.smokeOk) return new SandboxProvider();
  return new MockProvider();
}
