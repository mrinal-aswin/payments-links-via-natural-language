import { createContext, createElement, useContext, type ReactNode } from "react";

/** Client-side view of the API contract (mirrors the server's src/domain/types.ts). */
export type IntentStatus = "created" | "link_opened" | "collecting" | "succeeded" | "failed" | "expired" | "canceled";
export interface Payee { rail: string; alias: string; name?: string }
export interface Charge { amountMinor: number; currency: string; payee: Payee; purpose?: string; expiresIn?: number }
export interface ParseFlag { code: string; field: string; note?: string }
export interface ParseReason { code: string; field: string; message: string }
export type ParseResult =
  | { ok: true; decision: "confirm" | "force_confirm"; charge: Charge; flags: ParseFlag[] }
  | { ok: false; reasons: ParseReason[] };
export interface Created {
  id: string; status: IntentStatus; amount_minor: number; currency: string;
  management_token: string; link: { url: string; token: string; expires_at: string };
}
export interface Details {
  amount_minor: number; currency: string; payee_alias: string; payee_name: string | null;
  purpose: string | null; terms_hash: string;
}
export interface StatusResult { id: string; status: IntentStatus; attempt: { id: string; status: string } | null }

/** The API port the UI depends on — real over HTTP, faked in tests. */
export interface Api {
  parse(text: string): Promise<ParseResult>;
  createIntent(charge: Charge): Promise<Created>;
  resolve(token: string): Promise<{ ok: boolean }>;
  details(token: string): Promise<Details | null>;
  collect(token: string, termsHash: string, payerSession?: string): Promise<{ statusCode: number; id?: string; status?: string; attempt?: { status: string }; error?: string }>;
  status(id: string): Promise<StatusResult>;
  cancel(id: string, managementToken: string): Promise<boolean>;
  revoke(id: string, managementToken: string): Promise<boolean>;
  authStart(token: string): Promise<{ challengeId: string }>;
  authVerify(token: string, challengeId: string, code: string): Promise<{ session: string } | null>;
}

export function httpApi(base = ""): Api {
  const json = async (path: string, init?: RequestInit) => {
    const r = await fetch(base + path, { headers: { "content-type": "application/json" }, ...init });
    return { statusCode: r.status, body: await r.json().catch(() => ({})) };
  };
  return {
    async parse(text) { return (await json("/parse", { method: "POST", body: JSON.stringify({ text }) })).body as ParseResult; },
    async createIntent(charge) {
      return (await json("/v1/payment-intents", {
        method: "POST",
        body: JSON.stringify({ amountMinor: charge.amountMinor, currency: charge.currency, payee: charge.payee, purpose: charge.purpose, expiresIn: charge.expiresIn }),
      })).body as Created;
    },
    async resolve(token) { const r = await json(`/v1/payment-intents/by-link/${token}`); return { ok: r.statusCode === 200 }; },
    async details(token) { const r = await json(`/v1/payment-intents/by-link/${token}/details`, { method: "POST" }); return r.statusCode === 200 ? (r.body as Details) : null; },
    async collect(token, termsHash, payerSession) {
      const r = await json(`/v1/payment-intents/by-link/${token}/collect`, { method: "POST", headers: payerSession ? { "content-type": "application/json", "x-payer-auth": payerSession } : { "content-type": "application/json" }, body: JSON.stringify({ confirm_terms_hash: termsHash }) });
      const b = r.body as { id?: string; status?: string; attempt?: { status: string }; error?: string };
      return { statusCode: r.statusCode, id: b.id, status: b.status, attempt: b.attempt, error: b.error };
    },
    async status(id) { return (await json(`/v1/payment-intents/${id}`)).body as StatusResult; },
    async cancel(id, mgmt) { return (await json(`/v1/payment-intents/${id}/cancel`, { method: "POST", headers: { authorization: `Bearer ${mgmt}` } })).statusCode === 200; },
    async revoke(id, mgmt) { return (await json(`/v1/payment-intents/${id}/revoke-link`, { method: "POST", headers: { authorization: `Bearer ${mgmt}` } })).statusCode === 200; },
    async authStart(token) { return (await json(`/v1/payment-intents/by-link/${token}/auth/start`, { method: "POST" })).body as { challengeId: string }; },
    async authVerify(token, challengeId, code) { const r = await json(`/v1/payment-intents/by-link/${token}/auth/verify`, { method: "POST", body: JSON.stringify({ challenge_id: challengeId, code }) }); return r.statusCode === 200 ? (r.body as { session: string }) : null; },
  };
}

const ApiContext = createContext<Api | null>(null);
export function ApiProvider({ api, children }: { api: Api; children: ReactNode }) {
  return createElement(ApiContext.Provider, { value: api }, children);
}
export function useApi(): Api {
  const api = useContext(ApiContext);
  if (!api) throw new Error("useApi must be used within an ApiProvider");
  return api;
}

/** Client-side money formatting (display only — never computes). */
const EXP: Record<string, number> = { AED: 2, JPY: 0, KWD: 3 };
export function formatMinor(minor: number, currency: string): string {
  const exp = EXP[currency] ?? 2;
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  if (exp === 0) return `${currency} ${sign}${abs}`;
  const scale = 10 ** exp;
  return `${currency} ${sign}${Math.floor(abs / scale)}.${String(abs % scale).padStart(exp, "0")}`;
}
