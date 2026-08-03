/**
 * Provider-agnostic factory that resolves the configured `ModelClient`, or `undefined`
 * when the LLM fallback is disabled or misconfigured. Called once at server bootstrap;
 * the result is injected via `Deps.model`. `undefined` keeps `parseWithFallback`
 * rules-only — the deterministic core is never blocked by a missing/bad model config.
 */
import type { ModelClient } from "./model-client";
import { GeminiModelClient } from "./gemini-client";
import { modelEnabled, modelApiKey, modelProvider, modelId } from "../config";

export function createModelClient(): ModelClient | undefined {
  if (!modelEnabled()) return undefined; // no key -> rules-only
  const provider = modelProvider();
  if (provider === "gemini") {
    return new GeminiModelClient({ apiKey: modelApiKey(), model: modelId() });
  }
  // Unknown provider -> fail safe to rules-only rather than guess a wrong wire format.
  // eslint-disable-next-line no-console
  console.warn(`[model] unknown MODEL_PROVIDER="${provider}"; LLM fallback disabled (rules-only).`);
  return undefined;
}
