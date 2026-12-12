import type { Response, NextFunction } from 'express';
import { createFirebaseAuthGateway } from '../adapters/auth/firebase-auth-gateway.js';
import { createAuthMiddleware } from '../adapters/http/middleware/auth.js';
import type { AuthRequest } from '../adapters/http/types.js';

const authMiddlewareImpl = createAuthMiddleware(createFirebaseAuthGateway());

export async function authMiddleware(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  return authMiddlewareImpl(req, res, next);
}
