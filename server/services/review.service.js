import mongoose from 'mongoose';
import { Submission } from '../models/Submission.js';
import { User } from '../models/User.js';
import { ReviewLog } from '../models/ReviewLog.js';
import { SubmissionVersion } from '../models/SubmissionVersion.js';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import { ACCOUNT_STATUSES, ROLES, SUBMISSION_STATUSES } from '../constants/submissionStatus.js';
import { ApiError } from '../utils/ApiError.js';
import { assertValidStatusTransition } from './submissionWorkflow.service.js';
import { createSubmissionStatusNotification } from './notification.service.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Computes live MongoDB statistics for the Admin Dashboard.
 */
export async function getAdminDashboardStats({ reportingYear } = {}) {
  const match = {};
  if (reportingYear) {
    match.reportingYear = Number(reportingYear);
  }

  const [totalUsers, statusCounts] = await Promise.all([
    User.countDocuments({ role: ROLES.USER }),
    Submission.aggregate([
      ...(Object.keys(match).length ? [{ $match: match }] : []),
      { $group: { _id: '$submissionStatus', count: { $sum: 1 } } },
    ]),
  ]);

  const countsByStatus = statusCounts.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  const submitted = countsByStatus[SUBMISSION_STATUSES.SUBMITTED] || 0;
  const underReview = countsByStatus[SUBMISSION_STATUSES.UNDER_REVIEW] || 0;
  const pendingSector = countsByStatus[SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION] || 0;
  const pendingAdmin = countsByStatus[SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL] || 0;
  const approved =
    (countsByStatus[SUBMISSION_STATUSES.APPROVED] || 0) +
    (countsByStatus[SUBMISSION_STATUSES.PUBLISHED] || 0);
  const rejected =
    (countsByStatus[SUBMISSION_STATUSES.REJECTED] || 0) +
    (countsByStatus[SUBMISSION_STATUSES.REJECTED_BY_ADMIN] || 0) +
    (countsByStatus[SUBMISSION_STATUSES.REJECTED_BY_SECTOR_ADMIN] || 0);
  const changesRequested = countsByStatus[SUBMISSION_STATUSES.CHANGES_REQUESTED] || 0;
  const draft = countsByStatus[SUBMISSION_STATUSES.DRAFT] || 0;

  const totalSubmissions =
    Object.values(countsByStatus).reduce((sum, count) => sum + count, 0);

  const [sectorRows, recentSubmissions] = await Promise.all([
    Submission.aggregate([
      ...(Object.keys(match).length ? [{ $match: match }] : []),
      { $group: { _id: '$designatedCategory', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Submission.find(match)
      .sort({ submittedAt: -1, updatedAt: -1 })
      .limit(8)
      .select('title departmentUnit designatedCategory submittedAt submissionStatus'),
  ]);
  const sectorCounts = new Map(sectorRows.map(({ _id, count }) => [_id, count]));
  const bySector = DESIGNATED_PERSONS.map((category) => ({
    _id: category,
    count: sectorCounts.get(category) || 0,
  }));

  return {
    totalUsers,
    totalSubmissions,
    pendingSubmissions: submitted + underReview + pendingSector + pendingAdmin,
    pendingSectorVerification: pendingSector,
    pendingAdminApprovals: pendingAdmin,
    approvedSubmissions: approved,
    rejectedSubmissions: rejected,
    changesRequestedSubmissions:
      changesRequested +
      (countsByStatus[SUBMISSION_STATUSES.CHANGES_REQUESTED_FROM_USER] || 0) +
      (countsByStatus[SUBMISSION_STATUSES.CHANGES_REQUESTED_BY_ADMIN] || 0),
    draftSubmissions: draft,
    bySector,
    recentSubmissions,
  };
}

/**
 * Lists all submissions across departments for Admin review with filters, search, and pagination.
 */
export async function listAllSubmissionsForAdmin({
  submissionStatus,
  designatedCategory,
  department,
  reportingYear,
  submittedDate,
  search,
  page = 1,
  limit = 20,
} = {}) {
  const andConditions = [];

  if (submissionStatus && submissionStatus !== 'ALL') {
    const normalized = String(submissionStatus).trim().toUpperCase();
    if (normalized === 'PENDING') {
      andConditions.push({
        submissionStatus: {
          $in: [
            SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL,
            SUBMISSION_STATUSES.SUBMITTED,
            SUBMISSION_STATUSES.UNDER_REVIEW,
          ],
        },
      });
    } else if (normalized.includes(',')) {
      const list = normalized
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      andConditions.push({ submissionStatus: { $in: list } });
    } else {
      andConditions.push({ submissionStatus: normalized });
    }
  }

  if (designatedCategory && designatedCategory !== 'ALL') {
    andConditions.push({ designatedCategory });
  }

  if (department && department !== 'ALL') {
    const regex = new RegExp(escapeRegex(department.trim()), 'i');
    andConditions.push({
      $or: [{ departmentUnit: regex }, { designatedCategory: regex }],
    });
  }

  if (reportingYear) {
    andConditions.push({ reportingYear: Number(reportingYear) });
  }

  if (submittedDate) {
    const parsedDate = new Date(`${submittedDate}T00:00:00.000Z`);
    if (!Number.isNaN(parsedDate.getTime())) {
      const dayEnd = new Date(parsedDate.getTime() + 24 * 60 * 60 * 1000 - 1);
      andConditions.push({
        $or: [
          { submittedAt: { $gte: parsedDate, $lte: dayEnd } },
          { submittedAt: null, createdAt: { $gte: parsedDate, $lte: dayEnd } },
        ],
      });
    }
  }

  if (search && String(search).trim()) {
    const clean = String(search).trim().replace(/^#/, '');
    const regex = new RegExp(escapeRegex(clean), 'i');
    const searchOr = [
      { departmentUnit: regex },
      { designatedCategory: regex },
      { inChargeName: regex },
    ];
    if (mongoose.isValidObjectId(clean)) {
      searchOr.push({ _id: new mongoose.Types.ObjectId(clean) });
    } else if (/^[a-f0-9]{4,24}$/i.test(clean)) {
      searchOr.push({
        $expr: {
          $regexMatch: {
            input: { $toString: '$_id' },
            regex: escapeRegex(clean),
            options: 'i',
          },
        },
      });
    }
    andConditions.push({ $or: searchOr });
  }

  const filter = andConditions.length > 0 ? { $and: andConditions } : {};
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (safePage - 1) * safeLimit;

  const [totalItems, submissions] = await Promise.all([
    Submission.countDocuments(filter),
    Submission.find(filter)
      .populate('userId', 'departmentUnitName designatedCategory inChargeName officialEmail')
      .populate('reviewedBy', 'inChargeName officialEmail')
      .sort({ submittedAt: -1, updatedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(safeLimit),
  ]);

  return {
    submissions,
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalItems,
      totalPages: Math.max(1, Math.ceil(totalItems / safeLimit)),
    },
  };
}

/**
 * Transitions a submission status as ADMIN and records an immutable ReviewLog entry.
 */
export async function reviewSubmission({ submissionId, adminId, newStatus, remarks = '' }) {
  const adminAccount = await User.findById(adminId).select('role accountStatus');
  if (
    !adminAccount ||
    adminAccount.role !== ROLES.ADMIN ||
    adminAccount.accountStatus !== ACCOUNT_STATUSES.ACTIVE
  ) {
    throw new ApiError(403, 'Only active authorized administrators may perform editorial reviews');
  }

  const submission = await Submission.findById(submissionId);
  if (!submission) {
    throw new ApiError(404, 'Submission not found');
  }

  if (String(submission.userId) === String(adminId)) {
    throw new ApiError(403, 'Administrators cannot approve, reject, or review their own submission');
  }

  const trimmedRemarks = String(remarks || '').trim();
  if (
    (newStatus === SUBMISSION_STATUSES.REJECTED ||
      newStatus === SUBMISSION_STATUSES.CHANGES_REQUESTED ||
      newStatus === SUBMISSION_STATUSES.REJECTED_BY_ADMIN ||
      newStatus === SUBMISSION_STATUSES.CHANGES_REQUESTED_BY_ADMIN) &&
    !trimmedRemarks
  ) {
    throw new ApiError(400, 'Remarks are required when requesting corrections or rejecting a submission');
  }

  const previousStatus = submission.submissionStatus;
  assertValidStatusTransition(previousStatus, newStatus, adminAccount.role);

  const logEntry = await ReviewLog.create({
    submissionId: submission._id,
    adminId,
    actorId: adminId,
    actorRole: adminAccount.role,
    previousStatus,
    newStatus,
    remarks: trimmedRemarks,
    timestamp: new Date(),
  });

  submission.submissionStatus = newStatus;
  submission.adminRemarks = trimmedRemarks;
  submission.reviewedAt = logEntry.timestamp;
  submission.reviewedBy = adminId;

  await submission.save();
  await logEntry.populate('adminId', 'inChargeName designation officialEmail');
  await logEntry.populate('actorId', 'inChargeName designation officialEmail role');

  if (newStatus === SUBMISSION_STATUSES.CHANGES_REQUESTED_BY_ADMIN) {
    await createSubmissionStatusNotification({
      submission,
      statusType: 'ADMIN_CHANGES_REQUESTED',
      remarks: trimmedRemarks,
      recipientId: submission.sectorAdminId,
    });
  } else if (newStatus === SUBMISSION_STATUSES.REJECTED_BY_ADMIN) {
    await createSubmissionStatusNotification({
      submission,
      statusType: 'REJECTED',
      remarks: trimmedRemarks,
    });
  } else if (
    newStatus === SUBMISSION_STATUSES.APPROVED ||
    newStatus === SUBMISSION_STATUSES.PUBLISHED
  ) {
    await createSubmissionStatusNotification({
      submission,
      statusType: 'APPROVED',
      remarks: trimmedRemarks,
    });
  } else {
    await createSubmissionStatusNotification({
      submission,
      statusType: newStatus,
      remarks: trimmedRemarks,
    });
  }

  return { submission, reviewLog: logEntry };
}

/**
 * Retrieves chronological review decision history for a submission.
 */
export async function getSubmissionReviewLogs(submissionId) {
  const submission = await Submission.findById(submissionId).select('_id');
  if (!submission) {
    throw new ApiError(404, 'Submission not found');
  }

  return ReviewLog.find({ submissionId })
    .populate('adminId', 'inChargeName designation officialEmail')
    .populate('actorId', 'inChargeName designation officialEmail role')
    .sort({ timestamp: -1 });
}

export async function getSubmissionVersions(submissionId) {
  const submission = await Submission.findById(submissionId).select('_id');
  if (!submission) throw new ApiError(404, 'Submission not found');
  return SubmissionVersion.find({ submissionId })
    .populate('actorId', 'inChargeName designation officialEmail role')
    .sort({ createdAt: -1 });
}
