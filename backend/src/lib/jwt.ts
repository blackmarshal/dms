import jwt from 'jsonwebtoken';
import { randomBytes } from 'crypto';
import { env } from '@/config/env';

export interface AccessTokenPayload {
  sub: string;   // userId
  email: string;
  role: string;
  name: string;
}

/**
 * Sign an access JWT.
 * Expiry: 15 minutes (ACCESS_TOKEN_TTL_SECONDS env).
 * Stored in-memory on the frontend — NEVER in localStorage (§2).
 */
export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    issuer: 'dms-api',
    audience: 'dms-frontend',
  });
}

/**
 * Verify an access JWT. Throws on invalid or expired.
 */
export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'dms-api',
    audience: 'dms-frontend',
  }) as AccessTokenPayload;
}

/**
 * Generate a cryptographically random opaque refresh token.
 * NOT a JWT — stored hashed in the database.
 * Returns { rawToken, tokenId } where tokenId is sent in the cookie
 * alongside the rawToken so we can look it up for bcrypt comparison.
 */
export function generateOpaqueToken(): { rawToken: string } {
  const rawToken = randomBytes(64).toString('hex');
  return { rawToken };
}
