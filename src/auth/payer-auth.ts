import { newId } from "../util/ids";

/**
 * Payer authentication at capture (ADR-0007), behind a port. The practice build ships a
 * STUB OTP authenticator (no real delivery); a real build swaps in email/SMS OTP or a
 * wallet-app session. A session is bound to the specific link token it was issued for.
 */
export interface PayerAuthenticator {
  start(token: string): { challengeId: string };
  verify(challengeId: string, code: string): { session: string } | null;
  verifySession(session: string, token: string): boolean;
}

export class StubOtpAuthenticator implements PayerAuthenticator {
  private challenges = new Map<string, { token: string; code: string }>();
  private sessions = new Map<string, string>(); // session -> token

  constructor(private fixedCode = "000000") {}

  start(token: string): { challengeId: string } {
    const challengeId = newId("chal");
    this.challenges.set(challengeId, { token, code: this.fixedCode }); // "sends" the code out-of-band
    return { challengeId };
  }

  verify(challengeId: string, code: string): { session: string } | null {
    const c = this.challenges.get(challengeId);
    if (!c || c.code !== code) return null;
    const session = newId("psess");
    this.sessions.set(session, c.token);
    this.challenges.delete(challengeId);
    return { session };
  }

  verifySession(session: string, token: string): boolean {
    return this.sessions.get(session) === token;
  }
}
