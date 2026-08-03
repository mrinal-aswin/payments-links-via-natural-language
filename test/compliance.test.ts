import { describe, it, expect } from "vitest";
import { defaultCompliance, panInScope } from "../src/compliance/policy";

describe("compliance seams (M3)", () => {
  it("SCA/3DS is required in EEA/UK, not elsewhere", () => {
    expect(defaultCompliance.scaRequired("GENERIC_AED", "EEA")).toBe(true);
    expect(defaultCompliance.scaRequired("GENERIC_AED", "UK")).toBe(true);
    expect(defaultCompliance.scaRequired("GENERIC_AED", "AE")).toBe(false);
  });

  it("PAN is never in this app's PCI scope (hosted-fields tokenization)", () => {
    expect(panInScope()).toBe(false);
  });
});
