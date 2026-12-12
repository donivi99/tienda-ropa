import {
  PROTECTED_ADMIN_EMAIL as DEFAULT_PROTECTED_ADMIN_EMAIL,
  isProtectedAdminEmail as isProtectedAdminEmailDomain,
  getProtectedAdminEmail as getProtectedAdminEmailDomain,
} from '../domain/user/admin-policy.js';

export const PROTECTED_ADMIN_EMAIL = DEFAULT_PROTECTED_ADMIN_EMAIL;

export function isProtectedAdminEmail(email: string | undefined | null): boolean {
  return isProtectedAdminEmailDomain(email, process.env.ADMIN_SEED_EMAIL);
}

export function getProtectedAdminEmail(): string {
  return getProtectedAdminEmailDomain(process.env.ADMIN_SEED_EMAIL);
}
