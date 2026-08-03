import { describe, it, expect, afterEach } from "vitest";
import { envFlag, liveRailEnabled } from "../src/config";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

describe("non-deployable guard + env flags", () => {
  it("envFlag: empty-string AND unset both resolve to the default", () => {
    delete process.env.X_FLAG;
    expect(envFlag("X_FLAG", false)).toBe(false);
    process.env.X_FLAG = "";
    expect(envFlag("X_FLAG", false)).toBe(false);
    process.env.X_FLAG = "true";
    expect(envFlag("X_FLAG", false)).toBe(true);
    process.env.X_FLAG = "1";
    expect(envFlag("X_FLAG", false)).toBe(true);
    process.env.X_FLAG = "false";
    expect(envFlag("X_FLAG", true)).toBe(false);
  });

  it("live rail defaults OFF for unset and empty", () => {
    delete process.env.LIVE_RAIL_ENABLED;
    delete process.env.PAYER_AUTH_ENABLED;
    expect(liveRailEnabled()).toBe(false);
    process.env.LIVE_RAIL_ENABLED = "";
    expect(liveRailEnabled()).toBe(false);
  });

  it("refuses to enable the live rail without payer auth", () => {
    process.env.LIVE_RAIL_ENABLED = "true";
    delete process.env.PAYER_AUTH_ENABLED;
    expect(() => liveRailEnabled()).toThrow(/payer authentication/i);
  });
});
