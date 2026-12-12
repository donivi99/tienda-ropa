import type { Request } from 'express';
import type { AuthUser } from '../../domain/user/user.js';

export type { AuthUser };

export interface AuthRequest extends Request {
  user?: AuthUser;
}
