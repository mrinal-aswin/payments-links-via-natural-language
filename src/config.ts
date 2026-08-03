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
 * The model API key. `MODEL_API_KEY` is the provider-agnostic gate; `GEMINI_API_KEY` is
 * accepted as an alias because people naturally name the secret after the provider. Both
 * empty-string and unset resolve to "" (the empty-vs-unset guard).
 */
export function modelApiKey(): string {
  return envStr("MODEL_API_KEY", envStr("GEMINI_API_KEY", ""));
}

/**
 * The LLM fallback is enabled ONLY when a model key is present. A missing credential
 * disables the LLM path rather than crashing the deterministic rules core (ADR-0006 /
 * ADR-0011 config guard).
 */
export function modelEnabled(): boolean {
  return modelApiKey() !== "";
}

/** LLM provider id behind the ModelClient port (ADR-0011). Defaults to "gemini". */
export function modelProvider(): string {
  return envStr("MODEL_PROVIDER", "gemini").trim().toLowerCase();
}

/**
 * Model id sent in the provider request. Defaults to `gemini-flash-latest` — the auto-updating
 * alias that always resolves to a current flash model, so the default can't 404 when a pinned
 * version is retired (as gemini-2.5-flash-lite was). Override with MODEL_ID for a pinned version.
 */
export function modelId(): string {
  return envStr("MODEL_ID", "gemini-flash-latest");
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

/**
 * The public base URL that link URLs embed. Resolution order: an explicit PUBLIC_BASE_URL wins;
 * else a platform-injected external URL (Render sets RENDER_EXTERNAL_URL to the full https URL),
 * so a free-host deploy needs zero URL config and never has to predict its own subdomain; else
 * the dev default.
 */
export function publicBaseUrl(): string {
  return envStr("PUBLIC_BASE_URL", envStr("RENDER_EXTERNAL_URL", "https://pay.example.com"));
}

/**
 * Fail-safe config gate for a real deploy (NODE_ENV=production): refuse the dev encryption
 * key and require a public base URL (link URLs embed it). No-op in dev/tests. A platform-provided
 * RENDER_EXTERNAL_URL satisfies the base-URL requirement.
 */
export function assertProdConfig(): void {
  if (envStr("NODE_ENV", "") !== "production") return;
  if (!/^[0-9a-fA-F]{64}$/.test(envStr("FIELD_ENCRYPTION_KEY", ""))) {
    throw new Error("FIELD_ENCRYPTION_KEY must be a real 64-hex key in production (the dev default is refused).");
  }
  if (envStr("PUBLIC_BASE_URL", "") === "" && envStr("RENDER_EXTERNAL_URL", "") === "") {
    throw new Error("PUBLIC_BASE_URL is required in production — link URLs embed it (or let the platform set RENDER_EXTERNAL_URL).");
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
    publicBaseUrl: publicBaseUrl(),
    liveRail: liveRailEnabled(),
  };
}
