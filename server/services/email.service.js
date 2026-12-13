import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let customSender = null;

/**
 * Allows automated tests to intercept outgoing emails cleanly.
 */
export function setEmailSender(senderFn) {
  customSender = senderFn;
}

export function isSmtpConfigured() {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}

function createTransporter() {
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE === 'true',
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });
}

async function dispatchEmail(payload, { requiredInProduction = false, contextLabel = 'email' } = {}) {
  if (customSender) {
    return customSender(payload);
  }

  if (!isSmtpConfigured()) {
    if (requiredInProduction && env.NODE_ENV === 'production') {
      throw new Error(`SMTP configuration is required for ${contextLabel} delivery in production`);
    }
    console.warn(`SMTP is not configured; ${contextLabel} delivery skipped.`);
    return { delivered: false, reason: 'SMTP_NOT_CONFIGURED' };
  }

  const transporter = createTransporter();
  await transporter.verify();
  const info = await transporter.sendMail(payload);
  return { delivered: true, messageId: info.messageId };
}

/**
 * Sends a password reset email via configured SMTP or registered test sender.
 */
export async function sendPasswordResetEmail({ to, name, resetUrl }) {
  const payload = {
    from: env.SMTP_FROM || 'no-reply@tce.edu',
    to,
    subject: 'TCE Annual Newsletter 2026 Portal — Password Reset Request',
    text: `Hello ${name},\n\nWe received a request to reset your TCE Annual Newsletter 2026 Portal password.\nUse the single-use link below within 15 minutes:\n\n${resetUrl}\n\nIf you did not request this reset, you may safely ignore this email.`,
    html: `<p>Hello ${name},</p><p>We received a request to reset your TCE Annual Newsletter 2026 Portal password.</p><p><a href="${resetUrl}">Reset Password</a> (valid for 15 minutes, single-use).</p><p>If you did not request this reset, you may safely ignore this email.</p>`,
    resetUrl,
  };

  return dispatchEmail(payload, { requiredInProduction: true, contextLabel: 'password reset' });
}

const STATUS_EMAIL_LABELS = {
  SUBMISSION_RECEIVED: 'Submission Received',
  SECTOR_SUBMISSION_RECEIVED: 'New Submission Awaiting Sector Verification',
  ADMIN_SUBMISSION_RECEIVED: 'Submission Awaiting Admin Approval',
  SECTOR_CHANGES_REQUESTED: 'Sector Administrator Requested Changes',
  ADMIN_CHANGES_REQUESTED: 'Admin Requested Sector Changes',
  SECTOR_VERIFIED: 'Submission Forwarded to Admin',
  UNDER_REVIEW: 'Submission Under Review',
  APPROVED: 'Submission Approved',
  REJECTED: 'Submission Rejected',
  CHANGES_REQUESTED: 'Changes Requested on Submission',
};

/**
 * Sends transactional notification email for submission lifecycle updates when SMTP is configured.
 */
export async function sendSubmissionStatusEmail({
  to,
  name,
  departmentUnit,
  statusType,
  submissionId,
  remarks = '',
}) {
  if (!to) {
    return { delivered: false, reason: 'MISSING_RECIPIENT' };
  }
  const statusLabel = STATUS_EMAIL_LABELS[statusType] || statusType;
  const remarksBlock = remarks ? `\n\nAdministrator Remarks:\n${remarks}` : '';

  const payload = {
    from: env.SMTP_FROM || 'no-reply@tce.edu',
    to,
    subject: `TCE Annual Newsletter 2026 — ${statusLabel}`,
    text: `Hello ${name || 'Coordinator'},\n\nYour Annual Newsletter 2026 submission for ${departmentUnit} (ID: ${submissionId}) has updated status: ${statusLabel}.${remarksBlock}\n\nSign in to the TCE Annual Newsletter 2026 Portal for full details.`,
    html: `<p>Hello ${name || 'Coordinator'},</p><p>Your Annual Newsletter 2026 submission for <strong>${departmentUnit}</strong> (ID: <code>${submissionId}</code>) now has status: <strong>${statusLabel}</strong>.</p>${remarks ? `<p><strong>Administrator Remarks:</strong><br/>${remarks}</p>` : ''}<p>Please sign in to the TCE Annual Newsletter 2026 Portal to view details.</p>`,
    statusType,
    submissionId: String(submissionId),
  };

  return dispatchEmail(payload, { requiredInProduction: false, contextLabel: 'status notification' });
}
