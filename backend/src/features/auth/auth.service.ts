import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { addDays, addMinutes, addHours } from 'date-fns';
import { prisma } from '@/lib/prisma';
import { signAccessToken, generateOpaqueToken } from '@/lib/jwt';
import { AppError } from '@/middleware/errorHandler';
import { env } from '@/config/env';
import { emailQueue } from '@/jobs/queues';
import { logger } from '@/lib/logger';
import { UserRole, UserStatus } from '@prisma/client';

// ─── Types ─────────────────────────────────────────────────────────────────

export interface AuthTokens {
  accessToken: string;
  refreshTokenId: string;
  rawRefreshToken: string;
  expiresAt: Date;
}

interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
}

// ─── Login (§4.3) ────────────────────────────────────────────────────────────

export async function login(
  email: string,
  password: string,
  ip?: string,
  userAgent?: string
): Promise<{ tokens: AuthTokens; user: AuthenticatedUser }> {
  const user = await prisma.user.findUnique({ where: { email } });

  // User not found — generic error to prevent user enumeration
  if (!user) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  // Disabled account
  if (user.status === UserStatus.DISABLED) {
    throw new AppError(403, 'Account has been disabled', 'ACCOUNT_DISABLED');
  }

  // Invited but not yet accepted
  if (user.status === UserStatus.INVITED) {
    throw new AppError(
      403,
      'Please accept your invitation before logging in',
      'INVITE_PENDING'
    );
  }

  // Check lockout
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const minutesLeft = Math.ceil(
      (user.lockedUntil.getTime() - Date.now()) / 60_000
    );
    throw new AppError(
      423,
      `Account locked. Try again in ${minutesLeft} minute(s).`,
      'ACCOUNT_LOCKED'
    );
  }

  // Verify password — bcrypt cost factor 12 (§2)
  const passwordValid = await bcrypt.compare(password, user.passwordHash);

  if (!passwordValid) {
    const newFailCount = user.failedLoginCount + 1;
    const shouldLock = newFailCount >= env.LOGIN_LOCKOUT_ATTEMPTS;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: newFailCount,
        lockedUntil: shouldLock
          ? addMinutes(new Date(), env.LOGIN_LOCKOUT_DURATION_MINUTES)
          : undefined,
      },
    });

    // Log failed attempt
    await prisma.activityLog.create({
      data: {
        actorId: user.id,
        action: 'LOGIN_FAILED',
        targetType: 'USER',
        targetId: user.id,
        metadata: { ip, attemptCount: newFailCount },
      },
    });

    if (shouldLock) {
      throw new AppError(
        423,
        `Account locked after ${env.LOGIN_LOCKOUT_ATTEMPTS} failed attempts. Try again in ${env.LOGIN_LOCKOUT_DURATION_MINUTES} minutes.`,
        'ACCOUNT_LOCKED'
      );
    }

    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  // Success — reset failed counter
  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null },
  });

  // Generate tokens
  const tokens = await issueTokens(user.id, user.email, user.role, user.name, ip, userAgent);

  // Log successful login
  await prisma.activityLog.create({
    data: {
      actorId: user.id,
      action: 'LOGIN',
      targetType: 'USER',
      targetId: user.id,
      metadata: { ip, userAgent },
    },
  });

  logger.info({ userId: user.id, email: user.email }, 'User logged in');

  return {
    tokens,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
    },
  };
}

// ─── Refresh Token (§4.3) — Rotation + Reuse Detection ───────────────────────

export async function refresh(
  tokenId: string,
  rawToken: string,
  ip?: string,
  userAgent?: string
): Promise<{ tokens: AuthTokens; user: AuthenticatedUser }> {
  const tokenRecord = await prisma.refreshToken.findUnique({
    where: { id: tokenId },
    include: { user: true },
  });

  if (!tokenRecord) {
    throw new AppError(401, 'Invalid refresh token', 'INVALID_TOKEN');
  }

  // ─── REUSE DETECTION ───────────────────────────────────────────────────
  // If this token is already revoked, someone is reusing a rotated token.
  // Revoke the ENTIRE family to force re-login everywhere.
  if (tokenRecord.revoked) {
    logger.warn(
      { tokenId, familyId: tokenRecord.familyId },
      '⚠️  Refresh token reuse detected — revoking entire family'
    );

    await prisma.refreshToken.updateMany({
      where: { familyId: tokenRecord.familyId },
      data: { revoked: true },
    });

    throw new AppError(
      401,
      'Session compromised. Please log in again.',
      'TOKEN_REUSE_DETECTED'
    );
  }

  // Token expired
  if (tokenRecord.expiresAt < new Date()) {
    await prisma.refreshToken.update({
      where: { id: tokenId },
      data: { revoked: true },
    });
    throw new AppError(401, 'Refresh token expired', 'TOKEN_EXPIRED');
  }

  // Verify hash
  const valid = await bcrypt.compare(rawToken, tokenRecord.tokenHash);
  if (!valid) {
    throw new AppError(401, 'Invalid refresh token', 'INVALID_TOKEN');
  }

  const user = tokenRecord.user;

  if (user.status === UserStatus.DISABLED) {
    throw new AppError(403, 'Account has been disabled', 'ACCOUNT_DISABLED');
  }

  // ─── ROTATION ──────────────────────────────────────────────────────────
  // Revoke old token, issue new one in the same familyId
  const newTokens = await issueTokens(
    user.id,
    user.email,
    user.role,
    user.name,
    ip,
    userAgent,
    tokenRecord.familyId // Same family
  );

  await prisma.refreshToken.update({
    where: { id: tokenId },
    data: { revoked: true, replacedById: newTokens.refreshTokenId },
  });

  return {
    tokens: newTokens,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
    },
  };
}

// ─── Logout ─────────────────────────────────────────────────────────────────

export async function logout(
  tokenId: string,
  rawToken: string
): Promise<void> {
  const tokenRecord = await prisma.refreshToken.findUnique({
    where: { id: tokenId },
  });

  if (!tokenRecord || tokenRecord.revoked) return; // Silently succeed

  // Verify hash before revoking
  const valid = await bcrypt.compare(rawToken, tokenRecord.tokenHash);
  if (valid) {
    await prisma.refreshToken.update({
      where: { id: tokenId },
      data: { revoked: true },
    });
  }
}

// ─── Forgot Password ─────────────────────────────────────────────────────────

export async function forgotPassword(email: string): Promise<void> {
  // Always return 200 to prevent user enumeration (§auth service spec)
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.status === UserStatus.DISABLED) return;

  // Generate a reset token
  const resetToken = randomBytes(32).toString('hex');
  const expiresAt = addHours(new Date(), 1);

  // Store in EmailLog for validation later
  await prisma.emailLog.create({
    data: {
      userId: user.id,
      type: 'password_reset',
      payload: {
        resetToken: await bcrypt.hash(resetToken, env.BCRYPT_COST),
        expiresAt: expiresAt.toISOString(),
        used: false,
      },
      status: 'queued',
    },
  });

  // Enqueue email job
  await emailQueue.add('send-password-reset', {
    to: user.email,
    resetToken,
    userId: user.id,
  });

  logger.info({ email }, 'Password reset email enqueued');
}

// ─── Reset Password ──────────────────────────────────────────────────────────

export async function resetPassword(
  token: string,
  newPassword: string
): Promise<void> {
  // Find the most recent unused, unexpired password reset email log
  const logs = await prisma.emailLog.findMany({
    where: {
      type: 'password_reset',
      status: { in: ['queued', 'sent'] },
    },
    orderBy: { createdAt: 'desc' },
    take: 100, // Reasonable limit
  });

  // Find the matching log by comparing bcrypt hashes
  let matchedLog: (typeof logs)[0] | null = null;
  let userId: string | null = null;

  for (const log of logs) {
    const payload = log.payload as {
      resetToken: string;
      expiresAt: string;
      used: boolean;
    } | null;

    if (!payload || payload.used) continue;
    if (new Date(payload.expiresAt) < new Date()) continue;

    const matches = await bcrypt.compare(token, payload.resetToken);
    if (matches) {
      matchedLog = log;
      userId = log.userId;
      break;
    }
  }

  if (!matchedLog || !userId) {
    throw new AppError(
      400,
      'Invalid or expired password reset token',
      'INVALID_TOKEN'
    );
  }

  // Hash new password — cost factor 12
  const passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_COST);

  await prisma.$transaction([
    // Update password
    prisma.user.update({
      where: { id: userId },
      data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
    }),
    // Mark reset token as used
    prisma.emailLog.update({
      where: { id: matchedLog.id },
      data: { payload: { ...(matchedLog.payload as object), used: true } },
    }),
    // Revoke ALL refresh tokens for this user — force re-login everywhere
    prisma.refreshToken.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    }),
  ]);

  logger.info({ userId }, 'Password reset successful');
}

// ─── Accept Invite ───────────────────────────────────────────────────────────

export async function acceptInvite(
  token: string,
  name: string,
  password: string,
  ip?: string,
  userAgent?: string
): Promise<{ tokens: AuthTokens; user: AuthenticatedUser }> {
  // Find matching invite email log
  const logs = await prisma.emailLog.findMany({
    where: { type: 'invite', status: { in: ['queued', 'sent'] } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  let userId: string | null = null;
  let matchedLog: (typeof logs)[0] | null = null;

  for (const log of logs) {
    const payload = log.payload as {
      inviteToken: string;
      expiresAt: string;
      used: boolean;
    } | null;
    if (!payload || payload.used) continue;
    if (new Date(payload.expiresAt) < new Date()) continue;

    const matches = await bcrypt.compare(token, payload.inviteToken);
    if (matches) {
      matchedLog = log;
      userId = log.userId;
      break;
    }
  }

  if (!matchedLog || !userId) {
    throw new AppError(400, 'Invalid or expired invitation', 'INVALID_TOKEN');
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.status !== UserStatus.INVITED) {
    throw new AppError(400, 'Invitation already used', 'INVITE_USED');
  }

  const passwordHash = await bcrypt.hash(password, env.BCRYPT_COST);

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: { passwordHash, name, status: UserStatus.ACTIVE },
  });

  // Mark invite as used
  await prisma.emailLog.update({
    where: { id: matchedLog.id },
    data: { payload: { ...(matchedLog.payload as object), used: true } },
  });

  const tokens = await issueTokens(
    updatedUser.id,
    updatedUser.email,
    updatedUser.role,
    updatedUser.name,
    ip,
    userAgent
  );

  return {
    tokens,
    user: {
      id: updatedUser.id,
      email: updatedUser.email,
      name: updatedUser.name,
      role: updatedUser.role,
      status: updatedUser.status,
    },
  };
}

// ─── Token Issuance Helper ────────────────────────────────────────────────────

async function issueTokens(
  userId: string,
  email: string,
  role: UserRole,
  name: string,
  ip?: string,
  userAgent?: string,
  existingFamilyId?: string
): Promise<AuthTokens> {
  const accessToken = signAccessToken({ sub: userId, email, role, name });
  const { rawToken } = generateOpaqueToken();
  const tokenHash = await bcrypt.hash(rawToken, env.BCRYPT_COST);
  const familyId = existingFamilyId ?? randomBytes(16).toString('hex');
  const expiresAt = addDays(new Date(), env.REFRESH_TOKEN_TTL_DAYS);

  const tokenRecord = await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash,
      familyId,
      ip,
      userAgent,
      expiresAt,
    },
  });

  return {
    accessToken,
    refreshTokenId: tokenRecord.id,
    rawRefreshToken: rawToken,
    expiresAt,
  };
}
