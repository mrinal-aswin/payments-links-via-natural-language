import { describe, it, expect } from "vitest";
import { createLogger } from "../src/obs/logger";
import { errorMeta } from "../src/domain/error-taxonomy";

describe("structured logging + redaction", () => {
  it("redacts token/alias/amount/purpose but keeps the correlation id + status", () => {
    const lines: string[] = [];
    const log = createLogger((l) => lines.push(l), { request_id: "req_1" }).child({ route: "collect" });
    log.info("collect_dispatched", {
      token: "secret-token-xyz",
      payee_alias: "ranjit@upi",
      amount_minor: 50000,
      purpose: "design works",
      status: "collecting",
    });
    const out = lines[0];
    expect(out).toContain("req_1");
    expect(out).toContain("collecting");
    expect(out).toContain("[redacted]");
    expect(out).not.toContain("secret-token-xyz");
    expect(out).not.toContain("ranjit");
    expect(out).not.toContain("50000");
    expect(out).not.toContain("design works");
  });
});

describe("error taxonomy — retryable flags", () => {
  it("carries an explicit retryable flag + HTTP status per code", () => {
    expect(errorMeta("rate_limited").retryable).toBe(true);
    expect(errorMeta("rail_timeout").retryable).toBe(false); // pending, never auto-retried
    expect(errorMeta("intent_not_found").httpStatus).toBe(404);
    expect(errorMeta("already_collected").httpStatus).toBe(409);
    expect(errorMeta("unauthorized").httpStatus).toBe(401);
  });
});
