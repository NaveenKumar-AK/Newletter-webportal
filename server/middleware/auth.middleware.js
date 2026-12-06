import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ACCOUNT_STATUSES } from '../constants/submissionStatus.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAuthToken } from '../utils/jwt.js';

/**
 * Verifies the HTTP-only JWT cookie and attaches the active User record to req.user.
 */
export async function authenticate(req, _res, next) {
  try {
    const token = req.cookies?.[env.COOKIE_NAME];
    if (!token) {
      return next(new ApiError(401, 'Authentication required. Please log in.'));
    }

    let decoded;
    try {
      decoded = verifyAuthToken(token);
    } catch {
      return next(new ApiError(401, 'Invalid or expired authentication session.'));
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      return next(new ApiError(401, 'Account associated with this session no longer exists.'));
    }

    if (user.accountStatus !== ACCOUNT_STATUSES.ACTIVE) {
      return next(
        new ApiError(403, `Account is ${user.accountStatus.toLowerCase()}. Contact administrator.`),
      );
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Restricts route access to users holding one of the specified roles.
 */
export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, 'You do not have permission to perform this action.'));
    }
    return next();
  };
}
