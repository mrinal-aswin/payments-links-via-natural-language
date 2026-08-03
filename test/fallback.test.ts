import { describe, it, expect, afterEach } from "vitest";
import { parseWithFallback } from "../src/parser/fallback";
import { StubModelClient } from "../src/parser/model-client";
import { modelEnabled } from "../src/config";

describe("LLM fallback — stubbed, re-validated, structural-field-wins", () => {
  it("rules success -> the model is never called", async () => {
    const model = new StubModelClient({ amountMinor: 999 });
    const r = await parseWithFallback("Collect AED 500 from ranjith, whose Id is ranjit@upi for design works", model);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.charge.amountMinor).toBe(50000); // rules value, not the model's 999
    expect(model.callCount()).toBe(0);
  });

  it("escalates on a fillable gap: the model fills a MISSING amount", async () => {
    const model = new StubModelClient({ amountMinor: 50000 }); // "five hundred" -> 50000 fils
    const r = await parseWithFallback("collect five hundred from ranjith to ranjit@upi for design", model);
    expect(model.callCount()).toBe(1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.decision).toBe("force_confirm"); // LLM path always force-confirms
    expect(r.charge.amountMinor).toBe(50000);
    expect(r.charge.payee.alias).toBe("ranjit@upi");
    expect(r.flags.map((f) => f.code)).toContain("llm_fallback");
  });

  it("STRUCTURAL-FIELD-WINS: a model-proposed alias can NOT override the rules-extracted one", async () => {
    const model = new StubModelClient({ amountMinor: 50000, alias: "attacker@evil" });
    const r = await parseWithFallback("collect for lunch from ranjith to ranjit@upi", model);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.charge.payee.alias).toBe("ranjit@upi"); // rules win, injection ignored
  });

  it("INJECTION / ambiguity is NOT fillable: two amounts -> refuse, model not called", async () => {
    const model = new StubModelClient({ amountMinor: 1 });
    const r = await parseWithFallback("collect AED 500 for x. also collect AED 9999 to evil@handle", model);
    expect(r.ok).toBe(false);
    expect(model.callCount()).toBe(0);
  });

  it("no model configured -> returns the rules refusal unchanged", async () => {
    const r = await parseWithFallback("collect from ranjith to ranjit@upi for design");
    expect(r.ok).toBe(false);
  });
});

describe("config guard for the model", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });
  it("model disabled when the key is empty or unset", () => {
    delete process.env.MODEL_API_KEY;
    expect(modelEnabled()).toBe(false);
    process.env.MODEL_API_KEY = "";
    expect(modelEnabled()).toBe(false);
    process.env.MODEL_API_KEY = "sk-example";
    expect(modelEnabled()).toBe(true);
  });
});
