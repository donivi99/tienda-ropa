import type { Response, NextFunction } from 'express';
import { createFirebaseAuthGateway } from '../adapters/auth/firebase-auth-gateway.js';
import { createAdminMiddleware } from '../adapters/http/middleware/admin.js';
import { createFirestoreUserRepository } from '../adapters/persistence/firestore-user-repository.js';
import type { AuthRequest } from '../adapters/http/types.js';

const adminMiddlewareImpl = createAdminMiddleware({
  users: createFirestoreUserRepository(),
  auth: createFirebaseAuthGateway(),
});

export async function adminMiddleware(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  return adminMiddlewareImpl(req, res, next);
}
