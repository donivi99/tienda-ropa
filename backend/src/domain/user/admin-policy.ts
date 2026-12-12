export const PROTECTED_ADMIN_EMAIL = 'admin@tiendaropa.com';

export function isProtectedAdminEmail(
  email: string | undefined | null,
  envAdminEmail?: string | null,
): boolean {
  if (!email?.trim()) return false;
  const normalized = email.trim().toLowerCase();
  if (normalized === PROTECTED_ADMIN_EMAIL) return true;
  const envEmail = envAdminEmail?.trim().toLowerCase();
  return !!envEmail && normalized === envEmail;
}

export function getProtectedAdminEmail(envAdminEmail?: string | null): string {
  return envAdminEmail?.trim() || PROTECTED_ADMIN_EMAIL;
}
