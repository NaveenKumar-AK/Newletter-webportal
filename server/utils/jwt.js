import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

export const STANDARD_SESSION_TTL = '1d';
export const STANDARD_SESSION_MS = 24 * 60 * 60 * 1000; // 24 hours
export const EXTENDED_SESSION_TTL = '30d';
export const EXTENDED_SESSION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days (Remember Me)

function getJwtSecret() {
  const secret = env.JWT_SECRET || (env.NODE_ENV === 'test' ? process.env.JWT_SECRET : '');
  if (!secret) {
    if (env.NODE_ENV === 'production') {
      throw new ApiError(500, 'JWT_SECRET is not configured');
    }
    throw new ApiError(
      500,
      'JWT_SECRET is not set. Configure JWT_SECRET in server/.env to enable authentication.',
    );
  }
  return secret;
}

export function getSessionPolicy(rememberMe = false) {
  return rememberMe
    ? {
        rememberMe: true,
        expiresIn: EXTENDED_SESSION_TTL,
        maxAgeMs: EXTENDED_SESSION_MS,
      }
    : {
        rememberMe: false,
        expiresIn: env.JWT_EXPIRES_IN || STANDARD_SESSION_TTL,
        maxAgeMs: STANDARD_SESSION_MS,
      };
}

/**
 * Signs a JWT containing minimal non-sensitive identity claims.
 */
export function signAuthToken(user, { rememberMe = false, expiresIn } = {}) {
  const policy = getSessionPolicy(rememberMe);
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
    },
    getJwtSecret(),
    {
      expiresIn: expiresIn || policy.expiresIn,
      issuer: 'tce-newsletter-2026',
    },
  );
}

/**
 * Verifies a JWT and returns its decoded payload.
 */
export function verifyAuthToken(token) {
  return jwt.verify(token, getJwtSecret(), {
    issuer: 'tce-newsletter-2026',
  });
}

/**
 * Returns HTTP-only cookie configuration adhering to security guidelines.
 */
export function getAuthCookieOptions({ rememberMe = false } = {}) {
  const isProd = env.NODE_ENV === 'production';
  const sameSite = env.COOKIE_SAME_SITE || (isProd ? 'strict' : 'lax');
  const policy = getSessionPolicy(rememberMe);
  return {
    httpOnly: true,
    secure: isProd || sameSite === 'none',
    sameSite,
    maxAge: policy.maxAgeMs,
    path: '/',
  };
}
