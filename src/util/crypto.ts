import { createCipheriv, createDecipheriv, randomBytes, createHash, createHmac } from "node:crypto";
import { envStr } from "../config";

/**
 * Field-level encryption at rest (AES-256-GCM) for sensitive payee columns.
 * The key comes from FIELD_ENCRYPTION_KEY (64 hex chars). When unset, a DETERMINISTIC
 * dev key is derived so local practice + tests are stable — NEVER rely on it outside
 * local practice (the non-deployable build makes that explicit).
 */
function key(): Buffer {
  const hex = envStr("FIELD_ENCRYPTION_KEY", "");
  if (/^[0-9a-fA-F]{64}$/.test(hex)) return Buffer.from(hex, "hex");
  return createHash("sha256").update("dev-insecure-field-key").digest(); // 32 bytes
}

/** Returns `iv:tag:ciphertext`, all base64. */
export function encryptField(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${ct.toString("base64")}`;
}

export function decryptField(blob: string): string {
  const [ivB, tagB, ctB] = blob.split(":");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivB, "base64"));
  decipher.setAuthTag(Buffer.from(tagB, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ctB, "base64")), decipher.final()]).toString("utf8");
}

/**
 * Deterministic keyed index (HMAC) so `(rail, value_norm)` is searchable without
 * storing the alias in plaintext — the ciphertext itself is non-deterministic (random IV).
 */
export function blindIndex(value: string): string {
  return createHmac("sha256", key()).update(value).digest("base64url");
}
