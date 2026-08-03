import type { Provider, CollectRequest, CollectResult } from "./provider";

/**
 * Wraps a Provider with a circuit breaker: after `threshold` consecutive failures it
 * trips OPEN and short-circuits (no rail call) until `cooldownMs` elapses, then half-opens.
 * A success resets the count. Surfaces its state for observability.
 */
export class CircuitBreakerProvider implements Provider {
  private failures = 0;
  private openedAt = 0;

  constructor(
    private inner: Provider,
    private threshold = 3,
    private cooldownMs = 30_000,
    private now: () => number = () => Date.now(),
  ) {}

  private isOpen(): boolean {
    return this.failures >= this.threshold && this.now() - this.openedAt < this.cooldownMs;
  }

  state(): "open" | "closed" {
    return this.isOpen() ? "open" : "closed";
  }

  async collect(req: CollectRequest): Promise<CollectResult> {
    if (this.isOpen()) throw new Error("circuit_open");
    try {
      const r = await this.inner.collect(req);
      this.failures = 0;
      return r;
    } catch (e) {
      this.failures += 1;
      if (this.failures >= this.threshold) this.openedAt = this.now();
      throw e;
    }
  }

  status(providerRef: string): "pending" | "succeeded" | "failed" {
    return this.inner.status(providerRef);
  }
}
