import { User } from '../models/User.js';
import { Submission } from '../models/Submission.js';
import { ApiError } from '../utils/ApiError.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Updates non-privileged profile fields for the authenticated user.
 */
export async function updateUserProfile(userId, updates) {
  const account = await User.findById(userId).select('role');
  if (!account) throw new ApiError(404, 'User account not found');
  if (account.role === 'SECTOR_ADMIN') {
    throw new ApiError(403, 'Sector administrator account details cannot be changed');
  }

  const allowedFields = ['departmentUnitName', 'designatedCategory', 'inChargeName', 'designation'];
  const sanitizedUpdates = {};

  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      sanitizedUpdates[field] = updates[field];
    }
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { $set: sanitizedUpdates },
    { new: true, runValidators: true },
  );

  if (!user) {
    throw new ApiError(404, 'User account not found');
  }

  return user;
}

/**
 * Lists registered accounts for administrative management with search, filters, pagination,
 * and aggregated submission counts per department account.
 */
export async function listUsers({
  role,
  accountStatus,
  designatedCategory,
  search,
  page = 1,
  limit = 20,
} = {}) {
  const filter = {};
  if (role && role !== 'ALL') filter.role = role;
  if (accountStatus && accountStatus !== 'ALL') filter.accountStatus = accountStatus;
  if (designatedCategory && designatedCategory !== 'ALL') {
    filter.designatedCategory = designatedCategory;
  }

  if (search && String(search).trim()) {
    const regex = new RegExp(escapeRegex(String(search).trim()), 'i');
    filter.$or = [
      { departmentUnitName: regex },
      { inChargeName: regex },
      { officialEmail: regex },
      { designation: regex },
    ];
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (safePage - 1) * safeLimit;

  const [totalItems, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(safeLimit),
  ]);

  const userIds = users.map((u) => u._id);
  const countRows = userIds.length
    ? await Submission.aggregate([
        { $match: { userId: { $in: userIds } } },
        { $group: { _id: '$userId', count: { $sum: 1 } } },
      ])
    : [];

  const countMap = new Map(countRows.map((row) => [String(row._id), row.count]));
  const enrichedUsers = users.map((u) => {
    const obj = u.toObject ? u.toObject() : { ...u };
    obj.submissionCount = countMap.get(String(u._id)) || 0;
    return obj;
  });

  return {
    users: enrichedUsers,
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalItems,
      totalPages: Math.max(1, Math.ceil(totalItems / safeLimit)),
    },
  };
}

/**
 * Updates a user's account status (ADMIN only). Prevents self-suspension.
 */
export async function updateUserAccountStatus(targetUserId, accountStatus, actingAdminId) {
  if (String(targetUserId) === String(actingAdminId)) {
    throw new ApiError(400, 'Administrators cannot change their own account status');
  }

  const user = await User.findByIdAndUpdate(
    targetUserId,
    { $set: { accountStatus } },
    { new: true, runValidators: true },
  );

  if (!user) {
    throw new ApiError(404, 'User account not found');
  }

  return user;
}
