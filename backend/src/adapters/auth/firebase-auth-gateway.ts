import type {
  AuthClaimsGateway,
  VerifiedToken,
} from '../../application/ports/auth-claims-gateway.js';
import { getAdminAuth } from '../persistence/firebase.js';

export function createFirebaseAuthGateway(): AuthClaimsGateway {
  return {
    async verifyIdToken(token: string): Promise<VerifiedToken> {
      const decoded = await getAdminAuth().verifyIdToken(token, true);
      return {
        uid: decoded.uid,
        email: decoded.email ?? null,
        role: (decoded as Record<string, unknown>).role as string | undefined,
      };
    },

    async setRoleClaim(uid: string, role: string): Promise<void> {
      await getAdminAuth().setCustomUserClaims(uid, { role });
    },

    async getUserByEmail(email: string) {
      try {
        const user = await getAdminAuth().getUserByEmail(email);
        return { uid: user.uid, email: user.email };
      } catch {
        return null;
      }
    },
  };
}
