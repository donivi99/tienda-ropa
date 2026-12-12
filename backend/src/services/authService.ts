import { getAppRoot } from '../app-root.js';

const auth = () => getAppRoot().useCases.auth;

export const ensureUserProfile = (
  ...args: Parameters<ReturnType<typeof auth>['ensureUserProfile']>
) => auth().ensureUserProfile(...args);
export const registerUser = (...args: Parameters<ReturnType<typeof auth>['registerUser']>) =>
  auth().registerUser(...args);
export const getUserProfile = (...args: Parameters<ReturnType<typeof auth>['getUserProfile']>) =>
  auth().getUserProfile(...args);
export const updateUserProfile = (
  ...args: Parameters<ReturnType<typeof auth>['updateUserProfile']>
) => auth().updateUserProfile(...args);
export const getAllUsers = (...args: Parameters<ReturnType<typeof auth>['getAllUsers']>) =>
  auth().getAllUsers(...args);
export const getAdminUsersWithStats = (
  ...args: Parameters<ReturnType<typeof auth>['getAdminUsersWithStats']>
) => auth().getAdminUsersWithStats(...args);
export const getAdminUserDetail = (
  ...args: Parameters<ReturnType<typeof auth>['getAdminUserDetail']>
) => auth().getAdminUserDetail(...args);
export const setUserRole = (...args: Parameters<ReturnType<typeof auth>['setUserRole']>) =>
  auth().setUserRole(...args);

export type { UserOrderStats } from '../domain/user/user.js';
