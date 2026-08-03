import { createHmac, timingSafeEqual } from "node:crypto";

/** Canonical string signed by the rail: `${ts}.${providerRef}.${status}` (deterministic). */
export function canonical(providerRef: string, status: string, ts: number): string {
  return `${ts}.${providerRef}.${status}`;
}

export function signWebhook(secret: string, providerRef: string, status: string, ts: number): string {
  return createHmac("sha256", secret).update(canonical(providerRef, status, ts)).digest("hex");
}

/** Verify HMAC + timestamp tolerance (default 5 min). Constant-time signature compare. */
export function verifyWebhook(
  secret: string,
  providerRef: string,
  status: string,
  ts: number,
  signature: string,
  nowMs: number,
  toleranceMs = 5 * 60 * 1000,
): { ok: boolean; reason?: "invalid_request" | "stale_webhook" | "bad_signature" } {
  if (!Number.isFinite(ts)) return { ok: false, reason: "invalid_request" };
  if (Math.abs(nowMs - ts) > toleranceMs) return { ok: false, reason: "stale_webhook" };
  const expected = signWebhook(secret, providerRef, status, ts);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, reason: "bad_signature" };
  return { ok: true };
}
