import { describe, it, expect, afterEach } from "vitest";
import { envFlag, liveRailEnabled, publicBaseUrl, assertProdConfig } from "../src/config";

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

describe("publicBaseUrl resolver + prod guard (free-host friendly)", () => {
  it("explicit PUBLIC_BASE_URL wins over the platform URL", () => {
    process.env.PUBLIC_BASE_URL = "https://custom.example";
    process.env.RENDER_EXTERNAL_URL = "https://x.onrender.com";
    expect(publicBaseUrl()).toBe("https://custom.example");
  });

  it("falls back to Render's RENDER_EXTERNAL_URL when PUBLIC_BASE_URL is unset", () => {
    delete process.env.PUBLIC_BASE_URL;
    process.env.RENDER_EXTERNAL_URL = "https://collect-links-demo.onrender.com";
    expect(publicBaseUrl()).toBe("https://collect-links-demo.onrender.com");
  });

  it("falls back to the dev default when neither is set", () => {
    delete process.env.PUBLIC_BASE_URL;
    delete process.env.RENDER_EXTERNAL_URL;
    expect(publicBaseUrl()).toBe("https://pay.example.com");
  });

  it("prod guard accepts RENDER_EXTERNAL_URL in place of PUBLIC_BASE_URL", () => {
    process.env.NODE_ENV = "production";
    process.env.FIELD_ENCRYPTION_KEY = "a".repeat(64);
    delete process.env.PUBLIC_BASE_URL;
    process.env.RENDER_EXTERNAL_URL = "https://x.onrender.com";
    expect(() => assertProdConfig()).not.toThrow();
  });

  it("prod guard throws when NO base URL is available", () => {
    process.env.NODE_ENV = "production";
    process.env.FIELD_ENCRYPTION_KEY = "a".repeat(64);
    delete process.env.PUBLIC_BASE_URL;
    delete process.env.RENDER_EXTERNAL_URL;
    expect(() => assertProdConfig()).toThrow(/PUBLIC_BASE_URL is required/);
  });
});
