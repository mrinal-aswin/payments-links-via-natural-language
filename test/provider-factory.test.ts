import { describe, it, expect } from "vitest";
import { selectProvider, smokeTest } from "../src/rail/provider-factory";
import { SandboxProvider } from "../src/rail/sandbox-provider";
import { MockProvider } from "../src/rail/provider";

describe("provider factory + smoke gate (ADR-0009)", () => {
  it("live + smoke ok -> sandbox; otherwise mock (the one-flag rollback)", () => {
    expect(selectProvider({ liveRail: true, smokeOk: true })).toBeInstanceOf(SandboxProvider);
    expect(selectProvider({ liveRail: true, smokeOk: false })).toBeInstanceOf(MockProvider);
    expect(selectProvider({ liveRail: false, smokeOk: true })).toBeInstanceOf(MockProvider);
  });

  it("smokeTest passes for a reachable provider, fails when the provider throws", async () => {
    expect(await smokeTest(new SandboxProvider())).toBe(true);
    expect(await smokeTest(new MockProvider("timeout"))).toBe(false);
  });
});
