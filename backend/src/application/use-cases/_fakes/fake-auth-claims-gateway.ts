import type { AuthClaimsGateway, VerifiedToken } from '../../ports/auth-claims-gateway.js';

export class FakeAuthClaimsGateway implements AuthClaimsGateway {
  readonly roleClaims = new Map<string, string>();
  readonly usersByEmail = new Map<string, { uid: string; email?: string }>();
  tokens = new Map<string, VerifiedToken>();

  async verifyIdToken(token: string): Promise<VerifiedToken> {
    const verified = this.tokens.get(token);
    if (!verified) {
      throw new Error('Invalid token');
    }
    return verified;
  }

  async setRoleClaim(uid: string, role: string): Promise<void> {
    this.roleClaims.set(uid, role);
  }

  async getUserByEmail(email: string): Promise<{ uid: string; email?: string } | null> {
    return this.usersByEmail.get(email.toLowerCase()) ?? null;
  }
}