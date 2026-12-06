import { env } from '../config/env.js';
import { loginUser, registerUser } from '../services/auth.service.js';
import {
  requestPasswordReset,
  resetPasswordWithToken,
} from '../services/passwordReset.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { getAuthCookieOptions } from '../utils/jwt.js';

export const register = asyncHandler(async (req, res) => {
  const { user, token, sessionPolicy } = await registerUser(req.body);
  res.cookie(env.COOKIE_NAME, token, getAuthCookieOptions({ rememberMe: false }));

  return sendSuccess(res, {
    statusCode: 201,
    message: 'User account registered successfully',
    data: {
      user,
      sessionPolicy: {
        rememberMe: sessionPolicy.rememberMe,
        expiresIn: sessionPolicy.expiresIn,
      },
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const rememberMe = Boolean(req.body.rememberMe);
  const { user, token, sessionPolicy } = await loginUser(req.body);
  res.cookie(env.COOKIE_NAME, token, getAuthCookieOptions({ rememberMe }));

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Login successful',
    data: {
      user,
      sessionPolicy: {
        rememberMe: sessionPolicy.rememberMe,
        expiresIn: sessionPolicy.expiresIn,
      },
    },
  });
});

export const logout = asyncHandler(async (_req, res) => {
  res.clearCookie(env.COOKIE_NAME, {
    ...getAuthCookieOptions(),
    maxAge: 0,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged out successfully',
  });
});

export const getCurrentUser = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Authenticated user retrieved',
    data: { user: req.user },
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  await requestPasswordReset(req.body.officialEmail);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'If an account with that official email exists, a password reset link has been sent.',
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  await resetPasswordWithToken(req.body);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Password has been reset successfully. You may now sign in with your new password.',
  });
});
