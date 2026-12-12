export interface VerifiedToken {
  uid: string;
  email: string | null;
  role?: string;
}

export interface AuthClaimsGateway {
  verifyIdToken(token: string): Promise<VerifiedToken>;
  setRoleClaim(uid: string, role: string): Promise<void>;
  getUserByEmail(email: string): Promise<{ uid: string; email?: string } | null>;
}
