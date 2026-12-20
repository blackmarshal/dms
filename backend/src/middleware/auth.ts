import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { verifyAccessToken } from '@/lib/jwt';
import { AppError } from './errorHandler';

// ─── Extend Express Request type ─────────────────────────────────────────────
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: UserRole;
        name: string;
      };
    }
  }
}

/**
 * Middleware: Authenticate requests using JWT Bearer token.
 * Token is extracted from the Authorization header (never from cookies).
 * Attaches user payload to req.user.
 */
export function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
    return;
  }

  const token = authHeader.split(' ')[1];

  try {
    const payload = verifyAccessToken(token);
    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role as UserRole,
      name: payload.name,
    };
    next();
  } catch {
    next(new AppError(401, 'Invalid or expired token', 'TOKEN_EXPIRED'));
  }
}

/**
 * Middleware factory: Restrict access to specific roles.
 * Must be used AFTER authenticate middleware.
 *
 * @example router.get('/admin/users', authenticate, requireRole('ADMIN'), handler)
 */
export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          `Access denied. Required role: ${roles.join(' or ')}`,
          'FORBIDDEN'
        )
      );
      return;
    }

    next();
  };
}

// Convenience shortcuts
export const requireAdmin = requireRole(UserRole.ADMIN);
export const requireManagerOrAdmin = requireRole(
  UserRole.ADMIN,
  UserRole.MANAGER
);
