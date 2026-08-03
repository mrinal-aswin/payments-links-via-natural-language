import { describe, it, expect, afterEach, vi } from "vitest";
import { createModelClient } from "../src/parser/model-factory";
import { GeminiModelClient } from "../src/parser/gemini-client";

/**
 * Deterministic, zero-cost coverage of the provider factory (no real fetch). Guards the
 * three branches — disabled / gemini / unknown — that otherwise only ran in the nightly
 * RUN_GOLDEN suite. A regression here (e.g. flipping the enabled guard, or throwing on an
 * unknown provider) would crash server boot; these tests fail fast instead.
 */
describe("createModelClient — provider factory (fail-safe)", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("no MODEL_API_KEY / GEMINI_API_KEY (unset or empty) -> undefined (rules-only)", () => {
    delete process.env.MODEL_API_KEY;
    delete process.env.GEMINI_API_KEY;
    expect(createModelClient()).toBeUndefined();
    process.env.MODEL_API_KEY = "";
    expect(createModelClient()).toBeUndefined();
  });

  it("key + default provider -> a Gemini client (id starts 'gemini:')", () => {
    process.env.MODEL_API_KEY = "test-key";
    delete process.env.MODEL_PROVIDER;
    delete process.env.MODEL_ID;
    const c = createModelClient();
    expect(c).toBeInstanceOf(GeminiModelClient);
    expect(c!.id()).toMatch(/^gemini:/);
  });

  it("key + explicit MODEL_ID -> the id reflects the configured model", () => {
    process.env.MODEL_API_KEY = "test-key";
    process.env.MODEL_PROVIDER = "gemini";
    process.env.MODEL_ID = "gemini-2.0-flash";
    expect(createModelClient()!.id()).toBe("gemini:gemini-2.0-flash");
  });

  it("unknown MODEL_PROVIDER -> undefined + warns, NEVER throws (fail-safe to rules-only)", () => {
    process.env.MODEL_API_KEY = "test-key";
    process.env.MODEL_PROVIDER = "bogus";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(() => createModelClient()).not.toThrow();
    expect(createModelClient()).toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
