import { Submission } from '../models/Submission.js';
import { User } from '../models/User.js';
import { ReviewLog } from '../models/ReviewLog.js';
import { SubmissionVersion } from '../models/SubmissionVersion.js';
import {
  MAX_IMAGE_BYTES,
  MIN_IMAGE_BYTES,
  isValidPrintResolution,
} from '../models/Photograph.js';
import {
  ACCOUNT_STATUSES,
  ROLES,
  SUBMISSION_STATUSES,
  VERIFICATION_STATUSES,
} from '../constants/submissionStatus.js';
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
import { cleanupParentItemAssets } from './nestedAttachment.service.js';
import { cleanupMongoPhotos } from './photoStorage.service.js';
import { cleanupGridFsFiles } from './gridfsStorage.service.js';

function assertSubmissionAccess(submission, actor) {
  if (!submission) {
    throw new ApiError(404, 'Submission not found');
  }

  const isOwner = String(submission.userId) === String(actor._id);
  const isAssignedSectorAdmin =
    actor.role === ROLES.SECTOR_ADMIN &&
    String(submission.sectorAdminId) === String(actor._id) &&
    submission.designatedCategory === actor.designatedCategory;
  if (actor.role !== ROLES.ADMIN && !isOwner && !isAssignedSectorAdmin) {
    throw new ApiError(403, 'You are not authorized to access this submission');
  }
}

function assertSubmissionEditable(submission, actor) {
  assertSubmissionAccess(submission, actor);

  if (
    actor.role === ROLES.SECTOR_ADMIN &&
    (String(submission.sectorAdminId) !== String(actor._id) ||
      ![
        SUBMISSION_STATUSES.UNDER_SECTOR_REVIEW,
        SUBMISSION_STATUSES.CHANGES_REQUESTED_BY_ADMIN,
      ].includes(submission.submissionStatus))
  ) {
    throw new ApiError(403, 'Sector administrators may edit only their assigned submissions under review');
  }

  if (actor.role !== ROLES.SECTOR_ADMIN && String(submission.userId) !== String(actor._id)) {
    throw new ApiError(403, 'Only the owning unit representative may edit submission content');
  }

  if (
    actor.role !== ROLES.SECTOR_ADMIN &&
    !isEditableStatus(submission.submissionStatus)
  ) {
    throw new ApiError(
      400,
      `Submission cannot be modified while in ${submission.submissionStatus} status`,
    );
  }
}

function contentSnapshot(submission) {
  const snapshot = submission.toObject ? submission.toObject() : { ...submission };
  for (const field of [
    '_id',
    '__v',
    'userId',
    'sectorAdminId',
    'submissionStatus',
    'reviewedAt',
    'reviewedBy',
    'createdAt',
    'updatedAt',
    'submittedAt',
    'submitIdempotencyKey',
  ]) {
    delete snapshot[field];
  }
  return snapshot;
}

export async function createSubmission(actor, payload) {
  return Submission.create({
    userId: actor._id,
    title: payload.title || '',
    description: payload.description || '',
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
  const pendingSector = counts[SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION] || 0;
  const underSectorReview = counts[SUBMISSION_STATUSES.UNDER_SECTOR_REVIEW] || 0;
  const changesFromUser = counts[SUBMISSION_STATUSES.CHANGES_REQUESTED_FROM_USER] || 0;
  const pendingAdmin = counts[SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL] || 0;
  const changesByAdmin = counts[SUBMISSION_STATUSES.CHANGES_REQUESTED_BY_ADMIN] || 0;
  const submitted = counts[SUBMISSION_STATUSES.SUBMITTED] || 0;
  const underReview = counts[SUBMISSION_STATUSES.UNDER_REVIEW] || 0;
  const changesRequested = counts[SUBMISSION_STATUSES.CHANGES_REQUESTED] || 0;
  const approved =
    (counts[SUBMISSION_STATUSES.APPROVED] || 0) +
    (counts[SUBMISSION_STATUSES.PUBLISHED] || 0);
  const rejected =
    (counts[SUBMISSION_STATUSES.REJECTED] || 0) +
    (counts[SUBMISSION_STATUSES.REJECTED_BY_ADMIN] || 0) +
    (counts[SUBMISSION_STATUSES.REJECTED_BY_SECTOR_ADMIN] || 0);

  return {
    totalSubmissions: Object.values(counts).reduce((sum, count) => sum + count, 0),
    draftSubmissions: draft,
    pendingReview: pendingSector + underSectorReview + pendingAdmin + submitted + underReview,
    approvedSubmissions: approved,
    changesRequested: changesRequested + changesFromUser + changesByAdmin,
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
  const previousSnapshot =
    actor.role === ROLES.SECTOR_ADMIN ? contentSnapshot(submission) : null;

  const allowedFields = [
    'title',
    'description',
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
  if (actor.role === ROLES.SECTOR_ADMIN) {
    await SubmissionVersion.create({
      submissionId: submission._id,
      actorId: actor._id,
      actorRole: actor.role,
      changeType: 'SECTOR_EDIT',
      previousSnapshot,
      snapshot: contentSnapshot(submission),
    });
  }
  return submission;
}

function validatePhotoAssetFields(photo, label) {
  const errors = [];
  if (!photo.originalFileUrl || !photo.publicId) {
    errors.push(`${label} must include at least one uploaded original photograph.`);
  }
  if ((photo.additionalOriginalFiles?.length || 0) > 1) {
    errors.push(`${label} exceeds the maximum of two original photographs.`);
  }
  if (!isValidPrintResolution(photo.width, photo.height)) {
    errors.push(`${label}: Image resolution is below the required 2000 × 1500 pixels.`);
  }
  if (photo.fileSize < MIN_IMAGE_BYTES || photo.fileSize > MAX_IMAGE_BYTES) {
    errors.push(`${label}: Image file size must be between 1 MB and 10 MB.`);
  }
  return errors;
}

export function buildSubmissionValidationSummary(
  submission,
  verificationConfirmed = false,
) {
  const unitDetailsValid =
    Boolean(submission.departmentUnit?.trim().length >= 2) &&
    Boolean(submission.inChargeName?.trim().length >= 2) &&
    Boolean(submission.designation?.trim().length >= 2) &&
    Boolean(submission.designatedCategory);

  const yearHighlightsValid = isWithinWordRange(
    submission.yearAtAGlance,
    YEAR_AT_A_GLANCE_MIN_WORDS,
    YEAR_AT_A_GLANCE_MAX_WORDS,
  );

  const events = submission.events || [];
  const eventsValid = events.every(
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

  const eventPhotoErrors = [];
  let anyEventPhotoWarnings = false;
  events.forEach((ev, evIdx) => {
    (ev.photographs || []).forEach((photo, phIdx) => {
      const label = `Event #${evIdx + 1} Photograph #${phIdx + 1}`;
      if (!photo.title?.trim()) {
        eventPhotoErrors.push(`${label}: Photograph Title is required.`);
      }
      eventPhotoErrors.push(...validatePhotoAssetFields(photo, label));
      if (photo.qualityReport?.requiresAdminReview || photo.isScreenshotWarning) {
        anyEventPhotoWarnings = true;
      }
    });
  });

  const eventDocErrors = [];
  events.forEach((ev, evIdx) => {
    (ev.documents || []).forEach((doc, docIdx) => {
      if (!doc.fileUrl || !doc.publicId || !doc.originalFileName) {
        eventDocErrors.push(`Event #${evIdx + 1} Document #${docIdx + 1} is incomplete.`);
      }
    });
  });

  const achievements = submission.achievements || [];
  const achievementsValid = achievements.every(
    (ach) =>
      ach.achievementTitle?.trim() &&
      (ach.date || ach.reportingPeriod?.trim()) &&
      ach.description?.trim(),
  );

  const achievementPhotoErrors = [];
  let anyAchievementPhotoWarnings = false;
  achievements.forEach((ach, achIdx) => {
    (ach.photographs || []).forEach((photo, phIdx) => {
      const label = `Achievement #${achIdx + 1} Photograph #${phIdx + 1}`;
      if (!isWithinWordRange(photo.caption, CAPTION_MIN_WORDS, CAPTION_MAX_WORDS)) {
        achievementPhotoErrors.push(`${label}: Please provide a caption containing 20–40 words.`);
      }
      achievementPhotoErrors.push(...validatePhotoAssetFields(photo, label));
      if (photo.qualityReport?.requiresAdminReview || photo.isScreenshotWarning) {
        anyAchievementPhotoWarnings = true;
      }
    });
  });

  // Also check legacy top-level photographs if any exist on older records
  const legacyPhotoErrors = [];
  let anyLegacyPhotoWarnings = false;
  (submission.photographs || []).forEach((photo, idx) => {
    const label = `Photograph #${idx + 1}`;
    if (!isWithinWordRange(photo.caption, CAPTION_MIN_WORDS, CAPTION_MAX_WORDS)) {
      legacyPhotoErrors.push(`${label}: Please provide a caption containing 20–40 words.`);
    }
    legacyPhotoErrors.push(...validatePhotoAssetFields(photo, label));
    if (photo.qualityReport?.requiresAdminReview || photo.isScreenshotWarning) {
      anyLegacyPhotoWarnings = true;
    }
  });

  const achievementDocErrors = [];
  achievements.forEach((ach, achIdx) => {
    (ach.documents || []).forEach((doc, docIdx) => {
      if (!doc.fileUrl || !doc.publicId || !doc.originalFileName) {
        achievementDocErrors.push(`Achievement #${achIdx + 1} Document #${docIdx + 1} is incomplete.`);
      }
    });
  });

  const photoErrors = [...eventPhotoErrors, ...achievementPhotoErrors, ...legacyPhotoErrors];
  const anyPhotoWarnings =
    anyEventPhotoWarnings || anyAchievementPhotoWarnings || anyLegacyPhotoWarnings;

  const verificationValid = Boolean(verificationConfirmed);

  const sections = {
    unitDetails: unitDetailsValid,
    yearHighlights: yearHighlightsValid,
    events: eventsValid,
    eventPhotographs: eventPhotoErrors.length === 0,
    eventDocuments: eventDocErrors.length === 0,
    eventCharts: true,
    achievements: achievementsValid,
    achievementPhotographs: achievementPhotoErrors.length === 0 && legacyPhotoErrors.length === 0,
    achievementDocuments: achievementDocErrors.length === 0,
    achievementCharts: true,
    verification: verificationValid,
  };

  return {
    sections,
    photoErrors,
    eventPhotoErrors,
    achievementPhotoErrors,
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
    submission.submissionStatus === SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION &&
    submission.submitIdempotencyKey === idempotencyKey
  ) {
    return submission;
  }

  assertValidStatusTransition(
    submission.submissionStatus,
    SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION,
    actor.role,
  );

  const summary = buildSubmissionValidationSummary(submission, verificationConfirmed);
  const validationErrors = [];

  if (!summary.sections.unitDetails) {
    validationErrors.push({
      section: 'unitDetails',
      message: 'Unit details (Department / Unit, In-charge Name, Designation, Verification Routing) must be complete before submitting.',
    });
  }
  if (!summary.sections.yearHighlights) {
    validationErrors.push({
      section: 'yearHighlights',
      message: `Year Highlights - JAN 2026 - DEC 2026 (${YEAR_AT_A_GLANCE_MIN_WORDS}–${YEAR_AT_A_GLANCE_MAX_WORDS} words) must be complete before submitting.`,
    });
  }
  if (!summary.sections.events) {
    validationErrors.push({
      section: 'events',
      message: 'One or more event entries are incomplete.',
    });
  }
  if (!summary.sections.eventPhotographs) {
    validationErrors.push({
      section: 'eventPhotographs',
      message: summary.eventPhotoErrors[0] || 'One or more event photograph entries failed validation.',
    });
  }
  if (!summary.sections.eventDocuments) {
    validationErrors.push({
      section: 'eventDocuments',
      message: 'One or more event document entries are incomplete.',
    });
  }
  if (!summary.sections.achievements) {
    validationErrors.push({
      section: 'achievements',
      message: 'One or more achievement entries are incomplete.',
    });
  }
  if (!summary.sections.achievementPhotographs) {
    validationErrors.push({
      section: 'achievementPhotographs',
      message: summary.achievementPhotoErrors[0] || summary.photoErrors[0] || 'One or more achievement photograph entries failed validation.',
    });
  }
  if (!summary.sections.achievementDocuments) {
    validationErrors.push({
      section: 'achievementDocuments',
      message: 'One or more achievement document entries are incomplete.',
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
  const sectorAdmin = await User.findOne({
    role: ROLES.SECTOR_ADMIN,
    designatedCategory: submission.designatedCategory,
    accountStatus: ACCOUNT_STATUSES.ACTIVE,
  });
  if (!sectorAdmin) {
    throw new ApiError(
      409,
      `No active sector administrator is configured for ${submission.designatedCategory}`,
    );
  }

  const verificationStatus = summary.anyPhotoWarnings
    ? VERIFICATION_STATUSES.ISSUES_FOUND
    : VERIFICATION_STATUSES.VERIFIED;

  // Atomic conditional update prevents race-condition duplicate submissions
  const updated = await Submission.findOneAndUpdate(
    {
      _id: submission._id,
      userId: actor._id,
      submissionStatus: {
        $in: [
          SUBMISSION_STATUSES.DRAFT,
          SUBMISSION_STATUSES.CHANGES_REQUESTED,
          SUBMISSION_STATUSES.CHANGES_REQUESTED_FROM_USER,
        ],
      },
    },
    {
      $set: {
        sectorAdminId: sectorAdmin._id,
        verificationStatus,
        verificationConfirmed: true,
        verificationConfirmedAt: now,
        submitIdempotencyKey: idempotencyKey || null,
        submissionStatus: SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION,
        submittedAt: now,
      },
    },
    { new: true, runValidators: true },
  );

  if (!updated) {
    throw new ApiError(409, 'Submission has already been submitted or updated.');
  }

  const previousVersion = await SubmissionVersion.findOne({
    submissionId: updated._id,
  }).sort({ createdAt: -1 });
  await SubmissionVersion.create({
    submissionId: updated._id,
    actorId: actor._id,
    actorRole: actor.role,
    changeType: previousVersion ? 'USER_RESUBMISSION' : 'INITIAL_SUBMISSION',
    previousSnapshot: previousVersion?.snapshot || null,
    snapshot: contentSnapshot(updated),
  });

  await ReviewLog.create({
    submissionId: updated._id,
    actorId: actor._id,
    actorRole: actor.role,
    previousStatus: submission.submissionStatus,
    newStatus: updated.submissionStatus,
    timestamp: now,
  });

  await createSubmissionStatusNotification({
    submission: updated,
    statusType: 'SUBMISSION_RECEIVED',
  });
  await createSubmissionStatusNotification({
    submission: updated,
    statusType: 'SECTOR_SUBMISSION_RECEIVED',
    recipientId: sectorAdmin._id,
  });

  return updated;
}

export async function getSubmissionLogsForActor(submissionId, actor) {
  const submission = await Submission.findById(submissionId).select(
    '_id userId sectorAdminId designatedCategory',
  );
  assertSubmissionAccess(submission, actor);
  return ReviewLog.find({ submissionId: submission._id })
    .populate('adminId', 'inChargeName designation officialEmail')
    .populate('actorId', 'inChargeName designation officialEmail role')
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

  const events = submission.events || [];
  const achievements = submission.achievements || [];
  const legacyPhotoIds = (submission.photographs || []).flatMap((p) => [
    p.publicId,
    ...(p.additionalOriginalFiles || []).map((f) => f.publicId),
  ]);
  const legacyDocIds = [
    submission.wordDocument?.publicId,
    submission.statisticalFile?.publicId,
    ...(submission.chartEntries || []).map((c) => c.excelFile?.publicId),
  ].filter(Boolean);

  await submission.deleteOne();

  await Promise.all([
    ...events.map((ev) => cleanupParentItemAssets(ev)),
    ...achievements.map((ach) => cleanupParentItemAssets(ach)),
    legacyPhotoIds.length > 0 ? cleanupMongoPhotos(legacyPhotoIds) : Promise.resolve(),
    legacyDocIds.length > 0 ? cleanupGridFsFiles('documents', legacyDocIds) : Promise.resolve(),
  ]);

  return { deletedId: submission._id };
}

/**
 * Shared helper for adding an embedded Event, Achievement, or Photograph entry.
 */
export async function addSubmissionSubItem(submissionId, actor, fieldName, itemPayload) {
  const submission = await Submission.findById(submissionId);
  assertSubmissionEditable(submission, actor);
  const previousSnapshot =
    actor.role === ROLES.SECTOR_ADMIN ? contentSnapshot(submission) : null;

  submission[fieldName].push(itemPayload);
  await submission.save();
  if (previousSnapshot) {
    await SubmissionVersion.create({
      submissionId: submission._id,
      actorId: actor._id,
      actorRole: actor.role,
      changeType: 'SECTOR_EDIT',
      previousSnapshot,
      snapshot: contentSnapshot(submission),
    });
  }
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
  const previousSnapshot =
    actor.role === ROLES.SECTOR_ADMIN ? contentSnapshot(submission) : null;

  const item = submission[fieldName].id(itemId);
  if (!item) {
    throw new ApiError(404, `Item not found in ${fieldName}`);
  }

  Object.assign(item, itemPayload);
  await submission.save();
  if (previousSnapshot) {
    await SubmissionVersion.create({
      submissionId: submission._id,
      actorId: actor._id,
      actorRole: actor.role,
      changeType: 'SECTOR_EDIT',
      previousSnapshot,
      snapshot: contentSnapshot(submission),
    });
  }
  return item;
}

/**
 * Shared helper for removing an embedded Event, Achievement, or Photograph entry.
 */
export async function removeSubmissionSubItem(submissionId, itemId, actor, fieldName) {
  const submission = await Submission.findById(submissionId);
  assertSubmissionEditable(submission, actor);
  const previousSnapshot =
    actor.role === ROLES.SECTOR_ADMIN ? contentSnapshot(submission) : null;

  const item = submission[fieldName].id(itemId);
  if (!item) {
    throw new ApiError(404, `Item not found in ${fieldName}`);
  }

  const itemSnapshot = item.toObject ? item.toObject() : { ...item };
  item.deleteOne();
  await submission.save();
  if (fieldName === 'events' || fieldName === 'achievements') {
    await cleanupParentItemAssets(itemSnapshot);
  }
  if (previousSnapshot) {
    await SubmissionVersion.create({
      submissionId: submission._id,
      actorId: actor._id,
      actorRole: actor.role,
      changeType: 'SECTOR_EDIT',
      previousSnapshot,
      snapshot: contentSnapshot(submission),
    });
  }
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
