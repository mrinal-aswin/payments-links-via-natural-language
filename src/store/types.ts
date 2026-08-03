import type { ChargeRequest, IntentStatus, Rail } from "../domain/types";

export interface IntentRecord {
  id: string;
  merchantId: string;
  amountMinor: number;
  currency: string;
  payeeRail: Rail;
  payeeAlias: string; // decrypted for in-process use only
  payeeName?: string;
  purpose?: string;
  status: IntentStatus;
  termsHash: string;
  schemaVersion: number;
  expiresAt: number; // epoch ms
  createdBy: string;
  createdAt: number;
}

export interface LinkRecord {
  token: string;
  intentId: string;
  managementToken: string;
  maxUses: number;
  uses: number;
  expiresAt: number;
  revokedAt?: number;
}

export type AttemptStatus = "pending" | "succeeded" | "failed";

export interface AttemptRecord {
  id: string;
  intentId: string;
  idempotencyKey: string;
  requestFingerprint: string;
  providerRef?: string;
  status: AttemptStatus;
  responseSnapshot?: string;
  initiatedAt: number;
  resolvedAt?: number;
}

export interface CreateIntentInput {
  charge: ChargeRequest;
  token: string;
  managementToken: string;
  termsHash: string;
  createdBy: string;
  now: number;
  merchantId?: string; // 'anonymous' when not authenticated (ADR-0003/0008)
}

/** The store PORT — persistence is swappable; no raw SQL leaks past this boundary. */
export interface Store {
  createIntentWithLink(input: CreateIntentInput): { intent: IntentRecord; link: LinkRecord };
  getIntentById(id: string): IntentRecord | null;
  getLinkByIntentId(intentId: string): LinkRecord | null;
  resolveByToken(token: string): { intent: IntentRecord; link: LinkRecord } | null;
  /** Best-effort created -> link_opened on first resolve. */
  markLinkOpened(intentId: string, now: number): void;
  /** Atomic conditional transition to `collecting`; true iff exactly one row advanced. */
  tryBeginCollect(intentId: string, now: number): boolean;
  insertAttempt(a: AttemptRecord): { inserted: boolean; existing: AttemptRecord | null };
  getAttemptByKey(key: string): AttemptRecord | null;
  getAttemptByProviderRef(providerRef: string): AttemptRecord | null;
  getLatestAttempt(intentId: string): AttemptRecord | null;
  updateAttempt(
    id: string,
    patch: { status: AttemptStatus; providerRef?: string; responseSnapshot?: string; resolvedAt?: number },
  ): void;
  setIntentStatus(intentId: string, to: IntentStatus, reason: string, now: number): void;
  cancelIntent(intentId: string, now: number): boolean;
  revokeLink(token: string, now: number): boolean;
  recordTransition(intentId: string, from: IntentStatus, to: IntentStatus, reason: string, now: number): void;
  /** Retention: purge intents (and their children) whose expiry is older than `cutoff`. */
  purgeExpired(cutoff: number): number;
  /** DPDP erasure: overwrite the encrypted PII columns; the non-PII ledger stays intact. */
  shredIntentPii(intentId: string): void;
  close(): void;
}
