/**
 * The LLM extraction PORT (Phase 1 / M2). Deferred behind this seam so the real
 * provider (e.g. a structured-output Claude call) is config, and tests stub it. The
 * MVP never wires a real model — `MODEL_API_KEY` gates it; absent -> disabled.
 */
export interface ExtractionRequest {
  text: string;
}

/** The model proposes fields; the deterministic validator + rules always dispose. */
export interface ExtractionResponse {
  amountMinor?: number;
  currency?: string;
  alias?: string;
  name?: string;
  purpose?: string;
}

export interface ModelClient {
  id(): string;
  extract(req: ExtractionRequest): Promise<ExtractionResponse | null>;
  /** Optional: the last SANITIZED failure reason for observability (never the key/text); null if healthy. */
  lastError?(): string | null;
}

/**
 * Deterministic stub for the stub-the-model test discipline: returns a canned response
 * and counts calls, so orchestration is verified at zero token cost. NEVER asserts on
 * model prose — only observable effects.
 */
export class StubModelClient implements ModelClient {
  private calls = 0;
  constructor(
    private canned: ExtractionResponse | null,
    private modelId = "stub-1",
  ) {}
  id(): string {
    return this.modelId;
  }
  callCount(): number {
    return this.calls;
  }
  async extract(_req: ExtractionRequest): Promise<ExtractionResponse | null> {
    this.calls += 1;
    return this.canned;
  }
}
