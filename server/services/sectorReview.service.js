import { Submission } from '../models/Submission.js';
import { SubmissionVersion } from '../models/SubmissionVersion.js';
import { ReviewLog } from '../models/ReviewLog.js';
import { User } from '../models/User.js';
import { ACCOUNT_STATUSES, ROLES, SUBMISSION_STATUSES } from '../constants/submissionStatus.js';
import { ApiError } from '../utils/ApiError.js';
import { assertValidStatusTransition } from './submissionWorkflow.service.js';
import { createSubmissionStatusNotification } from './notification.service.js';
import { updateSubmission } from './submission.service.js';

const ACTION_STATUSES = Object.freeze({
  START_REVIEW: SUBMISSION_STATUSES.UNDER_SECTOR_REVIEW,
  VERIFY: SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL,
  REQUEST_USER_CHANGES: SUBMISSION_STATUSES.CHANGES_REQUESTED_FROM_USER,
  REJECT: SUBMISSION_STATUSES.REJECTED_BY_SECTOR_ADMIN,
});

function assertAssignedSubmission(submission, actor) {
  if (!submission) throw new ApiError(404, 'Submission not found');
  if (
    actor.role !== ROLES.SECTOR_ADMIN ||
    String(submission.sectorAdminId) !== String(actor._id) ||
    submission.designatedCategory !== actor.designatedCategory
  ) {
    throw new ApiError(404, 'Submission not found');
  }
}

export async function getSectorDashboardStats(actor) {
  const match = {
    sectorAdminId: actor._id,
    designatedCategory: actor.designatedCategory,
  };
  const [total, rows] = await Promise.all([
    Submission.countDocuments(match),
    Submission.aggregate([
      { $match: match },
      { $group: { _id: '$submissionStatus', count: { $sum: 1 } } },
    ]),
  ]);
  const counts = Object.fromEntries(rows.map(({ _id, count }) => [_id, count]));
  return {
    totalSubmissions: total,
    awaitingVerification: counts[SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION] || 0,
    underReview: counts[SUBMISSION_STATUSES.UNDER_SECTOR_REVIEW] || 0,
    forwardedToAdmin: counts[SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL] || 0,
    changesRequested:
      (counts[SUBMISSION_STATUSES.CHANGES_REQUESTED_FROM_USER] || 0) +
      (counts[SUBMISSION_STATUSES.CHANGES_REQUESTED_BY_ADMIN] || 0),
    rejected: counts[SUBMISSION_STATUSES.REJECTED_BY_SECTOR_ADMIN] || 0,
  };
}

export async function listSectorSubmissions(actor, { status, page = 1, limit = 20 } = {}) {
  const filter = {
    sectorAdminId: actor._id,
    designatedCategory: actor.designatedCategory,
  };
  if (status && status !== 'ALL') filter.submissionStatus = status;
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const [submissions, totalItems] = await Promise.all([
    Submission.find(filter)
      .populate('userId', 'departmentUnitName designatedCategory inChargeName officialEmail')
      .sort({ submittedAt: -1, updatedAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
    Submission.countDocuments(filter),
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

export async function getSectorSubmission(submissionId, actor) {
  const submission = await Submission.findById(submissionId).populate(
    'userId',
    'departmentUnitName designatedCategory inChargeName officialEmail',
  );
  assertAssignedSubmission(submission, actor);
  return submission;
}

export async function updateSectorSubmission(submissionId, actor, updates) {
  const submission = await Submission.findById(submissionId);
  assertAssignedSubmission(submission, actor);
  if (
    ![
      SUBMISSION_STATUSES.UNDER_SECTOR_REVIEW,
      SUBMISSION_STATUSES.CHANGES_REQUESTED_BY_ADMIN,
    ].includes(submission.submissionStatus)
  ) {
    throw new ApiError(400, 'Start or resume sector review before editing this submission');
  }
  return updateSubmission(submissionId, actor, updates);
}

export async function listSubmissionVersions(submissionId, actor) {
  const submission = await Submission.findById(submissionId).select(
    '_id userId sectorAdminId designatedCategory',
  );
  assertAssignedSubmission(submission, actor);
  return SubmissionVersion.find({ submissionId })
    .populate('actorId', 'inChargeName designation officialEmail role')
    .sort({ createdAt: -1 });
}

export async function reviewSectorSubmission({
  submissionId,
  actor,
  action,
  remarks = '',
}) {
  const activeActor = await User.findById(actor._id).select(
    'role accountStatus designatedCategory',
  );
  if (
    !activeActor ||
    activeActor.role !== ROLES.SECTOR_ADMIN ||
    activeActor.accountStatus !== ACCOUNT_STATUSES.ACTIVE
  ) {
    throw new ApiError(403, 'Only active sector administrators may verify submissions');
  }

  const submission = await Submission.findById(submissionId);
  assertAssignedSubmission(submission, activeActor);
  const trimmedRemarks = String(remarks || '').trim();
  if (
    ['REQUEST_USER_CHANGES', 'REJECT'].includes(action) &&
    !trimmedRemarks
  ) {
    throw new ApiError(400, 'A reason is required when requesting changes or rejecting a submission');
  }

  const previousStatus = submission.submissionStatus;
  if (action === 'SAVE_DRAFT') {
    if (previousStatus !== SUBMISSION_STATUSES.UNDER_SECTOR_REVIEW) {
      throw new ApiError(400, 'Only an in-progress sector review can be saved as a draft');
    }
    const savedLog = await ReviewLog.create({
      submissionId: submission._id,
      actorId: activeActor._id,
      actorRole: activeActor.role,
      previousStatus,
      newStatus: previousStatus,
      remarks: trimmedRemarks,
      timestamp: new Date(),
    });
    await savedLog.populate('actorId', 'inChargeName designation officialEmail role');
    return { submission, reviewLog: savedLog };
  }

  const newStatus = ACTION_STATUSES[action];
  if (!newStatus) throw new ApiError(400, 'Unsupported sector review action');
  assertValidStatusTransition(previousStatus, newStatus, activeActor.role);
  const admins =
    newStatus === SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL
      ? await User.find({
          role: ROLES.ADMIN,
          accountStatus: ACCOUNT_STATUSES.ACTIVE,
        }).select('_id')
      : [];
  if (newStatus === SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL && admins.length === 0) {
    throw new ApiError(409, 'No active Admin account is available to receive the verified submission');
  }

  const timestamp = new Date();
  const log = await ReviewLog.create({
    submissionId: submission._id,
    actorId: activeActor._id,
    actorRole: activeActor.role,
    previousStatus,
    newStatus,
    remarks: trimmedRemarks,
    timestamp,
  });
  submission.submissionStatus = newStatus;
  submission.adminRemarks = trimmedRemarks;
  submission.reviewedAt = timestamp;
  submission.reviewedBy = activeActor._id;
  await submission.save();
  await log.populate('actorId', 'inChargeName designation officialEmail role');

  if (newStatus === SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL) {
    await Promise.all(
      admins.map((admin) =>
        createSubmissionStatusNotification({
          submission,
          statusType: 'ADMIN_SUBMISSION_RECEIVED',
          recipientId: admin._id,
        }),
      ),
    );
    await createSubmissionStatusNotification({
      submission,
      statusType: 'SECTOR_VERIFIED',
    });
  } else if (newStatus === SUBMISSION_STATUSES.CHANGES_REQUESTED_FROM_USER) {
    await createSubmissionStatusNotification({
      submission,
      statusType: 'SECTOR_CHANGES_REQUESTED',
      remarks: trimmedRemarks,
    });
  } else if (newStatus === SUBMISSION_STATUSES.REJECTED_BY_SECTOR_ADMIN) {
    await createSubmissionStatusNotification({
      submission,
      statusType: 'REJECTED',
      remarks: trimmedRemarks,
    });
  } else if (newStatus === SUBMISSION_STATUSES.UNDER_SECTOR_REVIEW) {
    await createSubmissionStatusNotification({
      submission,
      statusType: 'UNDER_REVIEW',
    });
  }

  return { submission, reviewLog: log };
}
