import { Submission } from '../models/Submission.js';
import { ReviewLog } from '../models/ReviewLog.js';
import {
  MAX_IMAGE_BYTES,
  MIN_IMAGE_BYTES,
  isValidPrintResolution,
} from '../models/Photograph.js';
import { ROLES, SUBMISSION_STATUSES, VERIFICATION_STATUSES } from '../constants/submissionStatus.js';
import { ApiError } from '../utils/ApiError.js';
import {
  CAPTION_MAX_WORDS,
  CAPTION_MIN_WORDS,
  YEAR_AT_A_GLANCE_MAX_WORDS,
  YEAR_AT_A_GLANCE_MIN_WORDS,
  isWithinWordRange,
} from '../utils/wordCount.js';
import {
  assertValidStatusTransition,
  isEditableStatus,
} from './submissionWorkflow.service.js';
import { createSubmissionStatusNotification } from './notification.service.js';

function assertSubmissionAccess(submission, actor) {
  if (!submission) {
    throw new ApiError(404, 'Submission not found');
  }

  if (actor.role !== ROLES.ADMIN && String(submission.userId) !== String(actor._id)) {
    throw new ApiError(403, 'You are not authorized to access this submission');
  }
}

function assertSubmissionEditable(submission, actor) {
  assertSubmissionAccess(submission, actor);

  if (String(submission.userId) !== String(actor._id)) {
    throw new ApiError(403, 'Only the owning unit representative may edit submission content');
  }

  if (!isEditableStatus(submission.submissionStatus)) {
    throw new ApiError(
      400,
      `Submission cannot be modified while in ${submission.submissionStatus} status`,
    );
  }
}

export async function createSubmission(actor, payload) {
  return Submission.create({
    userId: actor._id,
    departmentUnit: payload.departmentUnit || actor.departmentUnitName,
    inChargeName: payload.inChargeName || actor.inChargeName || '',
    designation: payload.designation || actor.designation || '',
    designatedCategory: payload.designatedCategory || actor.designatedCategory,
    reportingYear: payload.reportingYear ?? 2026,
    yearAtAGlance: payload.yearAtAGlance ?? '',
    submissionStatus: SUBMISSION_STATUSES.DRAFT,
  });
}

export async function listUserSubmissions(
  userId,
  { page = 1, limit = 10, status } = {},
) {
  const filter = { userId };
  if (status) {
    filter.submissionStatus = status;
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const skip = (safePage - 1) * safeLimit;

  const [submissions, totalItems] = await Promise.all([
    Submission.find(filter)
      .sort({ updatedAt: -1, createdAt: -1 })
      .skip(skip)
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

export async function getUserSubmissionStats(userId) {
  const rows = await Submission.aggregate([
    { $match: { userId } },
    { $group: { _id: '$submissionStatus', count: { $sum: 1 } } },
  ]);

  const counts = Object.fromEntries(rows.map((r) => [r._id, r.count]));
  const draft = counts[SUBMISSION_STATUSES.DRAFT] || 0;
  const submitted = counts[SUBMISSION_STATUSES.SUBMITTED] || 0;
  const underReview = counts[SUBMISSION_STATUSES.UNDER_REVIEW] || 0;
  const changesRequested = counts[SUBMISSION_STATUSES.CHANGES_REQUESTED] || 0;
  const approved = counts[SUBMISSION_STATUSES.APPROVED] || 0;
  const rejected = counts[SUBMISSION_STATUSES.REJECTED] || 0;

  return {
    totalSubmissions: draft + submitted + underReview + changesRequested + approved + rejected,
    draftSubmissions: draft,
    pendingReview: submitted + underReview,
    approvedSubmissions: approved,
    changesRequested,
    rejectedSubmissions: rejected,
  };
}

export async function getSubmissionForActor(submissionId, actor) {
  const submission = await Submission.findById(submissionId);
  assertSubmissionAccess(submission, actor);
  return submission;
}

export async function updateSubmission(submissionId, actor, updates) {
  const submission = await Submission.findById(submissionId);
  assertSubmissionEditable(submission, actor);

  const allowedFields = [
    'departmentUnit',
    'inChargeName',
    'designation',
    'designatedCategory',
    'reportingYear',
    'yearAtAGlance',
  ];
  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      submission[field] = updates[field];
    }
  }

  await submission.save();
  return submission;
}

export function buildSubmissionValidationSummary(submission, verificationConfirmed = false) {
  const unitValid =
    Boolean(submission.departmentUnit?.trim().length >= 2) &&
    Boolean(submission.inChargeName?.trim().length >= 2) &&
    Boolean(submission.designation?.trim().length >= 2) &&
    Boolean(submission.designatedCategory) &&
    isWithinWordRange(
      submission.yearAtAGlance,
      YEAR_AT_A_GLANCE_MIN_WORDS,
      YEAR_AT_A_GLANCE_MAX_WORDS,
    );

  const eventsValid = (submission.events || []).every(
    (ev) =>
      ev.date &&
      ev.title?.trim() &&
      ev.venue?.trim() &&
      ev.organisingInstitution?.trim() &&
      ev.keyPersons?.trim() &&
      ev.designations?.trim() &&
      ev.participantsBeneficiaries?.trim() &&
      ev.outcome?.trim(),
  );

  const achievementsValid = (submission.achievements || []).every(
    (ach) =>
      ach.achievementTitle?.trim() &&
      ach.date &&
      ach.recipientName?.trim() &&
      ach.designation?.trim() &&
      ach.awardingInstitution?.trim() &&
      ach.rankPrize?.trim() &&
      ach.place?.trim() &&
      ach.description?.trim(),
  );

  const photoErrors = [];
  let anyPhotoWarnings = false;
  (submission.photographs || []).forEach((photo, idx) => {
    const label = `Photograph #${idx + 1}`;
    if (!photo.originalFileUrl || !photo.publicId) {
      photoErrors.push(`${label} must include at least one uploaded original photograph.`);
    }
    if ((photo.additionalOriginalFiles?.length || 0) > 1) {
      photoErrors.push(`${label} exceeds the maximum of two original photographs.`);
    }
    if (!isWithinWordRange(photo.caption, CAPTION_MIN_WORDS, CAPTION_MAX_WORDS)) {
      photoErrors.push(`${label}: Please provide a caption containing 20–40 words.`);
    }
    if (!isValidPrintResolution(photo.width, photo.height)) {
      photoErrors.push(`${label}: Image resolution is below the required 2000 × 1500 pixels.`);
    }
    if (photo.fileSize < MIN_IMAGE_BYTES || photo.fileSize > MAX_IMAGE_BYTES) {
      photoErrors.push(`${label}: Image file size must be between 1 MB and 10 MB.`);
    }
    if (photo.qualityReport?.requiresAdminReview || photo.isScreenshotWarning) {
      anyPhotoWarnings = true;
    }
  });

  const documentValid = Boolean(
    submission.wordDocument?.fileUrl &&
      submission.wordDocument?.publicId &&
      submission.wordDocument?.originalFileName,
  );

  const verificationValid = Boolean(verificationConfirmed);

  const sections = {
    unitDetails: unitValid,
    events: eventsValid,
    achievements: achievementsValid,
    photographs: photoErrors.length === 0,
    document: documentValid,
    verification: verificationValid,
  };

  return {
    sections,
    photoErrors,
    anyPhotoWarnings,
    allValid: Object.values(sections).every(Boolean),
  };
}

export async function submitSubmissionForReview(
  submissionId,
  actor,
  { verificationConfirmed = false, idempotencyKey = null } = {},
) {
  const submission = await Submission.findById(submissionId);
  assertSubmissionAccess(submission, actor);

  if (String(submission.userId) !== String(actor._id)) {
    throw new ApiError(403, 'Only the submission owner can submit it for review');
  }

  // Idempotent retry handling for repeated network submissions with matching key
  if (
    idempotencyKey &&
    submission.submissionStatus === SUBMISSION_STATUSES.SUBMITTED &&
    submission.submitIdempotencyKey === idempotencyKey
  ) {
    return submission;
  }

  assertValidStatusTransition(
    submission.submissionStatus,
    SUBMISSION_STATUSES.SUBMITTED,
    actor.role,
  );

  const summary = buildSubmissionValidationSummary(submission, verificationConfirmed);
  const validationErrors = [];

  if (!summary.sections.unitDetails) {
    validationErrors.push({
      section: 'unitDetails',
      message: `Unit details and Year at a Glance (${YEAR_AT_A_GLANCE_MIN_WORDS}–${YEAR_AT_A_GLANCE_MAX_WORDS} words) must be complete before submitting.`,
    });
  }
  if (!summary.sections.events) {
    validationErrors.push({
      section: 'events',
      message: 'One or more event entries are incomplete.',
    });
  }
  if (!summary.sections.achievements) {
    validationErrors.push({
      section: 'achievements',
      message: 'One or more achievement entries are incomplete.',
    });
  }
  if (!summary.sections.photographs) {
    validationErrors.push({
      section: 'photographs',
      message: summary.photoErrors[0] || 'One or more photograph entries failed validation.',
    });
  }
  if (!summary.sections.document) {
    validationErrors.push({
      section: 'document',
      message: 'A valid one A4-page Word document (.docx) is required before submitting.',
    });
  }
  if (!summary.sections.verification) {
    validationErrors.push({
      section: 'verification',
      message: 'You must confirm the verification statement before submitting.',
    });
  }

  if (validationErrors.length > 0) {
    throw new ApiError(400, validationErrors[0].message, validationErrors);
  }

  const now = new Date();
  const verificationStatus = summary.anyPhotoWarnings
    ? VERIFICATION_STATUSES.ISSUES_FOUND
    : VERIFICATION_STATUSES.VERIFIED;

  // Atomic conditional update prevents race-condition duplicate submissions
  const updated = await Submission.findOneAndUpdate(
    {
      _id: submission._id,
      userId: actor._id,
      submissionStatus: { $in: [SUBMISSION_STATUSES.DRAFT, SUBMISSION_STATUSES.CHANGES_REQUESTED] },
    },
    {
      $set: {
        verificationStatus,
        verificationConfirmed: true,
        verificationConfirmedAt: now,
        submitIdempotencyKey: idempotencyKey || null,
        submissionStatus: SUBMISSION_STATUSES.SUBMITTED,
        submittedAt: now,
      },
    },
    { new: true, runValidators: true },
  );

  if (!updated) {
    throw new ApiError(409, 'Submission has already been submitted or updated.');
  }

  await createSubmissionStatusNotification({
    submission: updated,
    statusType: 'SUBMISSION_RECEIVED',
  });

  return updated;
}

export async function getSubmissionLogsForActor(submissionId, actor) {
  const submission = await Submission.findById(submissionId).select('_id userId');
  assertSubmissionAccess(submission, actor);
  return ReviewLog.find({ submissionId: submission._id })
    .populate('adminId', 'inChargeName designation officialEmail')
    .sort({ timestamp: -1 });
}

export async function deleteDraftSubmission(submissionId, actor) {
  const submission = await Submission.findById(submissionId);
  assertSubmissionAccess(submission, actor);

  if (actor.role !== ROLES.ADMIN && String(submission.userId) !== String(actor._id)) {
    throw new ApiError(403, 'You are not authorized to delete this submission');
  }

  if (submission.submissionStatus !== SUBMISSION_STATUSES.DRAFT) {
    throw new ApiError(400, 'Only DRAFT submissions can be deleted');
  }

  await submission.deleteOne();
  return { deletedId: submission._id };
}

/**
 * Shared helper for adding an embedded Event, Achievement, or Photograph entry.
 */
export async function addSubmissionSubItem(submissionId, actor, fieldName, itemPayload) {
  const submission = await Submission.findById(submissionId);
  assertSubmissionEditable(submission, actor);

  submission[fieldName].push(itemPayload);
  await submission.save();
  return submission[fieldName][submission[fieldName].length - 1];
}

/**
 * Shared helper for updating an embedded Event, Achievement, or Photograph entry.
 */
export async function updateSubmissionSubItem(
  submissionId,
  itemId,
  actor,
  fieldName,
  itemPayload,
) {
  const submission = await Submission.findById(submissionId);
  assertSubmissionEditable(submission, actor);

  const item = submission[fieldName].id(itemId);
  if (!item) {
    throw new ApiError(404, `Item not found in ${fieldName}`);
  }

  Object.assign(item, itemPayload);
  await submission.save();
  return item;
}

/**
 * Shared helper for removing an embedded Event, Achievement, or Photograph entry.
 */
export async function removeSubmissionSubItem(submissionId, itemId, actor, fieldName) {
  const submission = await Submission.findById(submissionId);
  assertSubmissionEditable(submission, actor);

  const item = submission[fieldName].id(itemId);
  if (!item) {
    throw new ApiError(404, `Item not found in ${fieldName}`);
  }

  item.deleteOne();
  await submission.save();
  return { deletedId: itemId };
}

export async function updateSupportingData(submissionId, actor, supportingDataPayload) {
  const submission = await Submission.findById(submissionId);
  assertSubmissionEditable(submission, actor);

  submission.supportingData = {
    ...supportingDataPayload,
    uploadedAt: new Date(),
  };
  await submission.save();
  return submission.supportingData;
}
