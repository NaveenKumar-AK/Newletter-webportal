import bcrypt from 'bcrypt';
import { User } from '../models/User.js';
import { ACCOUNT_STATUSES, ROLES } from '../constants/submissionStatus.js';
import { ApiError } from '../utils/ApiError.js';
import { getSessionPolicy, signAuthToken } from '../utils/jwt.js';

const BCRYPT_SALT_ROUNDS = 12;

function normalizeOfficialEmail(officialEmail) {
  return String(officialEmail || '').trim().toLowerCase();
}

/**
 * Registers a standard USER account. Role is strictly hardcoded to USER
 * to prevent privilege escalation through public registration.
 */
export async function registerUser(payload) {
  const officialEmail = normalizeOfficialEmail(payload.officialEmail);
  const existing = await User.findOne({ officialEmail }).collation({
    locale: 'en',
    strength: 2,
  });
  if (existing) {
    throw new ApiError(409, 'An account with this official email already exists');
  }

  const passwordHash = await bcrypt.hash(payload.password, BCRYPT_SALT_ROUNDS);

  const user = await User.create({
    departmentUnitName: payload.departmentUnitName,
    designatedCategory: payload.designatedCategory,
    inChargeName: payload.inChargeName,
    designation: payload.designation,
    officialEmail,
    passwordHash,
    role: ROLES.USER,
    accountStatus: ACCOUNT_STATUSES.ACTIVE,
  });

  const token = signAuthToken(user, { rememberMe: false });
  return {
    user: user.toJSON(),
    token,
    sessionPolicy: getSessionPolicy(false),
  };
}

/**
 * Authenticates a USER or ADMIN using official email and password.
 * Enforces portalRole separation when specified by login endpoint/client.
 */
export async function loginUser({ officialEmail, password, rememberMe = false, portalRole }) {
  const normalizedEmail = normalizeOfficialEmail(officialEmail);
  const user = await User.findOne({ officialEmail: normalizedEmail })
    .collation({ locale: 'en', strength: 2 })
    .select('+passwordHash');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    throw new ApiError(401, 'Invalid email or password');
  }

  if (user.accountStatus !== ACCOUNT_STATUSES.ACTIVE) {
    throw new ApiError(
      403,
      `Account is currently ${user.accountStatus.toLowerCase()}. Please contact the administrator.`,
    );
  }

  if (portalRole && user.role !== portalRole) {
    throw new ApiError(
      403,
      `This account belongs to the ${user.role} portal. Please sign in through the appropriate portal.`,
    );
  }

  const token = signAuthToken(user, { rememberMe });
  return {
    user: user.toJSON(),
    token,
    sessionPolicy: getSessionPolicy(rememberMe),
  };
}
