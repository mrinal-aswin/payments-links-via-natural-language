import { createHash } from "node:crypto";
import { encryptField, decryptField } from "../util/crypto";

export const PARSER_VERSION = "rules-1";

/** Non-PII, tamper-evident (hash-chained) ledger entry. Carries NO raw input/alias/amount/purpose. */
export interface LedgerEntry {
  requestId: string;
  parserVersion: string;
  decision: string;
  reasonCodes: string[];
  currency: string;
  hasName: boolean;
  at: number;
  prevHash: string;
  hash: string;
}

export interface ParseAuditInput {
  requestId: string;
  decision: string; // confirm | force_confirm | refuse
  reasonCodes: string[];
  currency: string;
  rawInput: string;
  alias?: string;
  amountMinor?: number;
  purpose?: string;
  name?: string;
  at: number;
}

/**
 * Split-store parse audit (ADR-0006 item 9). A non-PII hash-chained ledger for
 * observability, and a SEPARATELY-ENCRYPTED PII payload keyed by request_id
 * (crypto-shreddable: drop the entry to erase). PII never enters the ledger or logs.
 */
export class AuditLog {
  private ledger: LedgerEntry[] = [];
  private pii = new Map<string, string>();

  recordParse(e: ParseAuditInput): void {
    const prevHash = this.ledger.length ? this.ledger[this.ledger.length - 1].hash : "genesis";
    const base = {
      requestId: e.requestId,
      parserVersion: PARSER_VERSION,
      decision: e.decision,
      reasonCodes: e.reasonCodes,
      currency: e.currency,
      hasName: e.name !== undefined && e.name !== "",
      at: e.at,
    };
    const hash = createHash("sha256").update(prevHash + JSON.stringify(base)).digest("hex");
    this.ledger.push({ ...base, prevHash, hash });
    this.pii.set(
      e.requestId,
      encryptField(JSON.stringify({ rawInput: e.rawInput, alias: e.alias, amountMinor: e.amountMinor, purpose: e.purpose })),
    );
  }

  ledgerEntries(): readonly LedgerEntry[] {
    return this.ledger;
  }

  /** Decrypt the PII payload for a request_id (or null). */
  getPii(requestId: string): { rawInput: string; alias?: string; amountMinor?: number; purpose?: string } | null {
    const blob = this.pii.get(requestId);
    return blob ? JSON.parse(decryptField(blob)) : null;
  }

  /** Crypto-shred: drop the PII key so the ledger stays but the PII is unrecoverable. */
  shred(requestId: string): void {
    this.pii.delete(requestId);
  }

  /** Verify the hash chain is intact (tamper-evidence). */
  verifyChain(): boolean {
    let prev = "genesis";
    for (const e of this.ledger) {
      if (e.prevHash !== prev) return false;
      const base = {
        requestId: e.requestId, parserVersion: e.parserVersion, decision: e.decision,
        reasonCodes: e.reasonCodes, currency: e.currency, hasName: e.hasName, at: e.at,
      };
      if (createHash("sha256").update(prev + JSON.stringify(base)).digest("hex") !== e.hash) return false;
      prev = e.hash;
    }
    return true;
  }
}
