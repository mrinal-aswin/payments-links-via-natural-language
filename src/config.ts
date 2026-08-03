/**
 * Config + the NON-DEPLOYABLE guard (ADR-0001 / ADR-0006). The live-rail flag
 * defaults OFF; both empty-string and unset resolve to OFF (the empty-vs-unset
 * guard). Enabling a live rail while payer auth is absent is refused, loudly.
 */

/** Boolean env flag: empty-string AND unset both resolve to `def`. */
export function envFlag(name: string, def = false): boolean {
  const v = process.env[name];
  if (v === undefined || v.trim() === "") return def;
  const s = v.trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes" || s === "on";
}

/** String env: empty-string AND unset both resolve to `def`. */
export function envStr(name: string, def: string): string {
  const v = process.env[name];
  return v === undefined || v.trim() === "" ? def : v;
}

/**
 * The LLM fallback is enabled ONLY when a model key is present. Both empty-string and
 * unset resolve to disabled — a missing credential disables the LLM path rather than
 * crashing the deterministic rules core (ADR-0006 config guard).
 */
export function modelEnabled(): boolean {
  return envStr("MODEL_API_KEY", "") !== "";
}

export const NON_DEPLOYABLE_BANNER = [
  "==================================================================",
  "  NON-DEPLOYABLE PRACTICE BUILD - MOCK RAIL ONLY.",
  "  No payer authentication (ADR-0001); no real money moves.",
  "==================================================================",
].join("\n");

/**
 * Live-rail guard. Returns whether the live rail is active — which, in this
 * practice build, is always false because payer auth does not exist. If someone
 * sets LIVE_RAIL_ENABLED without PAYER_AUTH_ENABLED, we throw rather than proceed.
 */
export function liveRailEnabled(): boolean {
  const wantLive = envFlag("LIVE_RAIL_ENABLED", false);
  const payerAuth = envFlag("PAYER_AUTH_ENABLED", false);
  if (wantLive && !payerAuth) {
    throw new Error(
      "REFUSING to enable the live rail: payer authentication is not implemented (ADR-0001). " +
        "This is a non-deployable practice build - keep LIVE_RAIL_ENABLED off.",
    );
  }
  return wantLive && payerAuth;
}

export function assertMockRail(): void {
  if (liveRailEnabled()) {
    throw new Error("the live rail must not be active in the practice build");
  }
}

export interface AppConfig {
  port: number;
  publicBaseUrl: string;
  liveRail: boolean;
}

export function loadConfig(): AppConfig {
  return {
    port: Number(envStr("PORT", "8787")),
    publicBaseUrl: envStr("PUBLIC_BASE_URL", "https://pay.example.com"),
    liveRail: liveRailEnabled(),
  };
}
