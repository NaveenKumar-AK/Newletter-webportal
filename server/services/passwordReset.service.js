import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { PasswordResetToken } from '../models/PasswordResetToken.js';
import { ACCOUNT_STATUSES } from '../constants/submissionStatus.js';
import { ApiError } from '../utils/ApiError.js';
import { sendPasswordResetEmail } from './email.service.js';

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const BCRYPT_SALT_ROUNDS = 12;

export function hashResetToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

/**
 * Initiates a password reset without revealing whether the email exists.
 */
export async function requestPasswordReset(officialEmail) {
  const normalizedEmail = String(officialEmail || '').trim().toLowerCase();
  const user = await User.findOne({ officialEmail: normalizedEmail });

  if (!user || user.accountStatus !== ACCOUNT_STATUSES.ACTIVE) {
    return { accepted: true };
  }

  // Invalidate any prior unused tokens for this user
  await PasswordResetToken.updateMany(
    { userId: user._id, usedAt: null },
    { $set: { usedAt: new Date() } },
  );

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  await PasswordResetToken.create({
    userId: user._id,
    tokenHash,
    expiresAt,
  });

  const resetUrl = `${env.CLIENT_URL}/reset-password?token=${rawToken}`;
  await sendPasswordResetEmail({
    to: user.officialEmail,
    name: user.inChargeName,
    resetUrl,
  });

  return { accepted: true };
}

/**
 * Validates and consumes a single-use password reset token, updating the user's password.
 */
export async function resetPasswordWithToken({ token, newPassword }) {
  const tokenHash = hashResetToken(token);

  const consumedToken = await PasswordResetToken.findOneAndUpdate(
    {
      tokenHash,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { $set: { usedAt: new Date() } },
    { new: true },
  );

  if (!consumedToken) {
    throw new ApiError(400, 'Password reset link is invalid or has expired');
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  const user = await User.findByIdAndUpdate(
    consumedToken.userId,
    { $set: { passwordHash } },
    { new: true },
  );

  if (!user) {
    throw new ApiError(404, 'Account no longer exists');
  }

  return { reset: true };
}
