import type { Response, NextFunction } from 'express';
import type { AuthClaimsGateway } from '../../../application/ports/auth-claims-gateway.js';
import type { UserRepository } from '../../../application/ports/user-repository.js';
import type { AuthRequest } from '../types.js';

export function createAdminMiddleware(deps: {
  users: UserRepository;
  auth: AuthClaimsGateway;
}) {
  return async function adminMiddleware(
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    if (!req.user) {
      res.status(401).json({ error: 'No autenticado' });
      return;
    }

    if (req.user.role === 'admin') {
      next();
      return;
    }

    try {
      const userData = await deps.users.findById(req.user.uid);

      if (!userData || userData.role !== 'admin') {
        res.status(403).json({ error: 'Acceso denegado. Se requiere rol admin' });
        return;
      }

      await deps.auth.setRoleClaim(req.user.uid, 'admin');
      req.user.role = 'admin';
      next();
    } catch (err) {
      console.error('Error al verificar permisos admin:', err);
      res.status(500).json({ error: 'Error al verificar permisos' });
    }
  };
}
