import { describe, it, expect } from "vitest";
import { StubModelClient } from "../src/parser/model-client";
import { parseWithFallback } from "../src/parser/fallback";
import { createModelClient } from "../src/parser/model-factory";

const RUN_GOLDEN = process.env.RUN_GOLDEN === "1";

/**
 * The REAL-model golden suite runs NIGHTLY (RUN_GOLDEN=1 + MODEL_API_KEY), never on the
 * PR gate — so a nondeterministic model can never flake the deterministic PR pipeline.
 * Asserts on the observable ChargeRequest CONTRACT (shape/invariants), never on model prose.
 */
describe.skipIf(!RUN_GOLDEN)("nightly golden contract (real model)", () => {
  it("constructs the configured real ModelClient from MODEL_API_KEY", () => {
    const model = createModelClient();
    expect(model, "MODEL_API_KEY must be set for the nightly golden suite").toBeTruthy();
    expect(model!.id()).toMatch(/^gemini:/);
  });

  it("escalates on a fillable gap and re-validates against the real model", async () => {
    const model = createModelClient();
    expect(model).toBeTruthy();
    const r = await parseWithFallback("collect five hundred dirhams from ranjith, id ranjit@upi, for design", model!);
    // Tolerant: the model is nondeterministic. Assert only on the contract that MUST hold.
    if (r.ok) {
      expect(r.decision).toBe("force_confirm"); // LLM path always force-confirms
      expect(r.charge.currency).toBe("AED"); // currency is rules-owned, never the model's
      expect(r.charge.amountMinor).toBeGreaterThan(0);
      expect(Number.isSafeInteger(r.charge.amountMinor)).toBe(true);
    } else {
      expect(Array.isArray(r.reasons)).toBe(true); // a refusal is an acceptable, safe outcome
    }
  });
});

/** Always-on, zero-cost: proves the fallback contract shape the golden suite depends on. */
describe("golden contract shape (stubbed, always-on)", () => {
  it("a well-formed model response yields a valid, re-validated ChargeRequest", async () => {
    const model = new StubModelClient({ amountMinor: 50000 });
    const r = await parseWithFallback("collect five hundred from ranjith to ranjit@upi", model);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.charge.amountMinor).toBe(50000);
  });
});
