import { Router } from 'express';
import {
  loginController,
  refreshController,
  logoutController,
  forgotPasswordController,
  resetPasswordController,
  acceptInviteController,
} from './auth.controller';
import { authenticate } from '@/middleware/auth';
import {
  loginRateLimiter,
  refreshRateLimiter,
  forgotPasswordRateLimiter,
} from '@/middleware/rateLimiter';

export const authRouter = Router();

// Rate limiters applied specifically to auth endpoints (§4.3, §11)
authRouter.post('/login', loginRateLimiter, loginController);
authRouter.post('/refresh', refreshRateLimiter, refreshController);
authRouter.post('/logout', authenticate, logoutController);
authRouter.post('/forgot-password', forgotPasswordRateLimiter, forgotPasswordController);
authRouter.post('/reset-password', resetPasswordController);
authRouter.post('/accept-invite', acceptInviteController);
