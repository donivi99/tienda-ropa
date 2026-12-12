import type { Response, NextFunction } from 'express';
import type { AuthClaimsGateway } from '../../../application/ports/auth-claims-gateway.js';
import type { AuthRequest } from '../types.js';

export function createAuthMiddleware(auth: AuthClaimsGateway) {
  return async function authMiddleware(
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Token no proporcionado' });
      return;
    }

    const token = header.split('Bearer ')[1];

    try {
      const decoded = await auth.verifyIdToken(token);
      req.user = {
        uid: decoded.uid,
        email: decoded.email ?? null,
        role: decoded.role,
      };
      next();
    } catch {
      res.status(401).json({ error: 'Token inválido o expirado' });
    }
  };
}
