import nodemailer from 'nodemailer';
import { env } from '@/config/env';
import { logger } from './logger';

// ─── Transporter ─────────────────────────────────────────────────────────────
export const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  auth:
    env.SMTP_USER && env.SMTP_PASS
      ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
      : undefined,
});

// ─── Email Templates ──────────────────────────────────────────────────────────

export async function sendInviteEmail(
  to: string,
  name: string,
  inviteToken: string
): Promise<void> {
  const acceptUrl = `${env.FRONTEND_ORIGIN}/accept-invite?token=${inviteToken}`;
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: 'You have been invited to DMS',
    html: `
      <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 20px; background: #0f172a; color: #e2e8f0; border-radius: 12px;">
        <h1 style="color: #818cf8; margin-bottom: 8px;">Welcome to DMS</h1>
        <p>Hi ${name},</p>
        <p>You've been invited to join the Document Management System. Click the button below to set your password and get started.</p>
        <a href="${acceptUrl}" style="display: inline-block; margin: 24px 0; padding: 12px 24px; background: #6366f1; color: #fff; border-radius: 8px; text-decoration: none; font-weight: 600;">
          Accept Invitation
        </a>
        <p style="color: #94a3b8; font-size: 14px;">This link expires in 48 hours. If you didn't expect this invitation, you can ignore this email.</p>
      </div>
    `,
  });
  logger.info({ to }, 'Invite email sent');
}

export async function sendPasswordResetEmail(
  to: string,
  resetToken: string
): Promise<void> {
  const resetUrl = `${env.FRONTEND_ORIGIN}/reset-password?token=${resetToken}`;
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: 'Reset your DMS password',
    html: `
      <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 20px; background: #0f172a; color: #e2e8f0; border-radius: 12px;">
        <h1 style="color: #818cf8; margin-bottom: 8px;">Password Reset</h1>
        <p>We received a request to reset your DMS password. Click the button below to choose a new password.</p>
        <a href="${resetUrl}" style="display: inline-block; margin: 24px 0; padding: 12px 24px; background: #6366f1; color: #fff; border-radius: 8px; text-decoration: none; font-weight: 600;">
          Reset Password
        </a>
        <p style="color: #94a3b8; font-size: 14px;">This link expires in 1 hour. If you didn't request a password reset, you can safely ignore this email.</p>
      </div>
    `,
  });
  logger.info({ to }, 'Password reset email sent');
}

export async function sendShareNotificationEmail(
  to: string,
  documentName: string,
  sharedByName: string,
  documentId: string
): Promise<void> {
  const docUrl = `${env.FRONTEND_ORIGIN}/documents/${documentId}`;
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: `${sharedByName} shared a document with you`,
    html: `
      <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 20px; background: #0f172a; color: #e2e8f0; border-radius: 12px;">
        <h1 style="color: #818cf8; margin-bottom: 8px;">Document Shared</h1>
        <p><strong>${sharedByName}</strong> has shared the document <strong>"${documentName}"</strong> with you.</p>
        <a href="${docUrl}" style="display: inline-block; margin: 24px 0; padding: 12px 24px; background: #6366f1; color: #fff; border-radius: 8px; text-decoration: none; font-weight: 600;">
          View Document
        </a>
      </div>
    `,
  });
  logger.info({ to, documentName }, 'Share notification email sent');
}

export async function sendWeeklyDigestEmail(
  to: string,
  activities: Array<{ action: string; targetId: string; createdAt: Date }>
): Promise<void> {
  const rows = activities
    .map(
      (a) =>
        `<tr><td style="padding: 8px; border-bottom: 1px solid #1e293b;">${a.action}</td>
         <td style="padding: 8px; border-bottom: 1px solid #1e293b; color: #94a3b8;">${new Date(a.createdAt).toLocaleDateString()}</td></tr>`
    )
    .join('');

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: 'Your DMS Weekly Activity Digest',
    html: `
      <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 20px; background: #0f172a; color: #e2e8f0; border-radius: 12px;">
        <h1 style="color: #818cf8; margin-bottom: 8px;">Weekly Activity Digest</h1>
        <p>Here's a summary of activity in your DMS from the past week:</p>
        <table style="width: 100%; border-collapse: collapse; margin-top: 16px;">
          <thead>
            <tr>
              <th style="text-align: left; padding: 8px; color: #94a3b8; border-bottom: 2px solid #334155;">Action</th>
              <th style="text-align: left; padding: 8px; color: #94a3b8; border-bottom: 2px solid #334155;">Date</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <p style="color: #94a3b8; font-size: 14px; margin-top: 24px;">Log in to DMS for the full activity log.</p>
      </div>
    `,
  });
  logger.info({ to }, 'Weekly digest email sent');
}
