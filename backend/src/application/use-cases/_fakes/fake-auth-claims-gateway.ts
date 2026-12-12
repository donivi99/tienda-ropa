import type { AuthClaimsGateway, VerifiedToken } from '../../ports/auth-claims-gateway.js';

export function createFakeAuthClaimsGateway(options?: {
  tokens?: Map<string, VerifiedToken>;
  emails?: Map<string, { uid: string; email?: string }>;
}): AuthClaimsGateway & { claims: Map<string, string> } {
  const claims = new Map<string, string>();
  const tokens = options?.tokens ?? new Map();
  const emails = options?.emails ?? new Map();

  return {
    claims,
    async verifyIdToken(token) {
      const found = tokens.get(token);
      if (!found) throw new Error('invalid token');
      return found;
    },
    async setRoleClaim(uid, role) {
      claims.set(uid, role);
    },
    async getUserByEmail(email) {
      return emails.get(email.trim().toLowerCase()) ?? null;
    },
  };
}
