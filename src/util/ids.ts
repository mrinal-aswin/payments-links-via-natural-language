import { randomBytes } from "node:crypto";

/**
 * Opaque, URL-safe, non-sequential public token. 16 bytes = 128-bit (spec floor);
 * base64url so it is safe in a path segment and carries no payment data.
 */
export function csprngToken(byteLen = 16): string {
  return randomBytes(byteLen).toString("base64url");
}

/** Prefixed resource id, e.g. `pi_XXXX`, `col_XXXX`. */
export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(9).toString("base64url")}`;
}

/** One-time management token returned at creation — the anonymous creator's revoke credential. */
export function managementToken(): string {
  return `mgmt_${randomBytes(24).toString("base64url")}`;
}
