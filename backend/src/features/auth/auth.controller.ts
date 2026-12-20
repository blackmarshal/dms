import { Request, Response, NextFunction } from 'express';
import {
  LoginSchema,
  ForgotPasswordSchema,
  ResetPasswordSchema,
  AcceptInviteSchema,
} from './auth.schema';
import {
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  acceptInvite,
} from './auth.service';
import { env } from '@/config/env';

// ─── Cookie Helper ────────────────────────────────────────────────────────────

function setRefreshCookie(
  res: Response,
  tokenId: string,
  rawToken: string,
  expiresAt: Date
): void {
  // Cookie value: "tokenId:rawToken" — allows lookup by ID then bcrypt verify
  res.cookie('refreshToken', `${tokenId}:${rawToken}`, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/auth/refresh', // Only sent to the refresh endpoint
    expires: expiresAt,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/auth/refresh',
  });
}

function parseRefreshCookie(
  cookieValue: string
): { tokenId: string; rawToken: string } | null {
  const parts = cookieValue.split(':');
  if (parts.length < 2) return null;
  const [tokenId, ...rest] = parts;
  return { tokenId, rawToken: rest.join(':') };
}

// ─── Controllers ─────────────────────────────────────────────────────────────

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = LoginSchema.parse(req.body);
    const ip = req.ip;
    const userAgent = req.headers['user-agent'];

    const { tokens, user } = await login(body.email, body.password, ip, userAgent);

    setRefreshCookie(res, tokens.refreshTokenId, tokens.rawRefreshToken, tokens.expiresAt);

    res.json({
      accessToken: tokens.accessToken,
      user,
    });
  } catch (err) {
    next(err);
  }
}

export async function refreshController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const cookieValue = req.cookies['refreshToken'];
    if (!cookieValue) {
      res.status(401).json({ error: 'No refresh token', code: 'UNAUTHORIZED' });
      return;
    }

    const parsed = parseRefreshCookie(cookieValue);
    if (!parsed) {
      res.status(401).json({ error: 'Malformed refresh token', code: 'INVALID_TOKEN' });
      return;
    }

    const ip = req.ip;
    const userAgent = req.headers['user-agent'];

    const { tokens, user } = await refresh(
      parsed.tokenId,
      parsed.rawToken,
      ip,
      userAgent
    );

    setRefreshCookie(res, tokens.refreshTokenId, tokens.rawRefreshToken, tokens.expiresAt);

    res.json({
      accessToken: tokens.accessToken,
      user,
    });
  } catch (err) {
    clearRefreshCookie(res);
    next(err);
  }
}

export async function logoutController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const cookieValue = req.cookies['refreshToken'];
    if (cookieValue) {
      const parsed = parseRefreshCookie(cookieValue);
      if (parsed) {
        await logout(parsed.tokenId, parsed.rawToken);
      }
    }

    clearRefreshCookie(res);
    res.json({ message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
}

export async function forgotPasswordController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = ForgotPasswordSchema.parse(req.body);
    await forgotPassword(body.email);
    // Always return 200 to prevent user enumeration
    res.json({ message: 'If that email exists, a reset link has been sent.' });
  } catch (err) {
    next(err);
  }
}

export async function resetPasswordController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = ResetPasswordSchema.parse(req.body);
    await resetPassword(body.token, body.newPassword);
    res.json({ message: 'Password reset successfully. Please log in.' });
  } catch (err) {
    next(err);
  }
}

export async function acceptInviteController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = AcceptInviteSchema.parse(req.body);
    const ip = req.ip;
    const userAgent = req.headers['user-agent'];

    const { tokens, user } = await acceptInvite(
      body.token,
      body.name,
      body.password,
      ip,
      userAgent
    );

    setRefreshCookie(res, tokens.refreshTokenId, tokens.rawRefreshToken, tokens.expiresAt);

    res.status(201).json({
      accessToken: tokens.accessToken,
      user,
    });
  } catch (err) {
    next(err);
  }
}
