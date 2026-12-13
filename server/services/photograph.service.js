import { Submission } from '../models/Submission.js';
import { ROLES } from '../constants/submissionStatus.js';
import { ApiError } from '../utils/ApiError.js';
import { isEditableStatus } from './submissionWorkflow.service.js';
import { inspectImageQuality } from './imageQuality.service.js';
import {
  cleanupMongoPhotos,
  getPhotoFromMongo,
  uploadPhotoToMongo,
} from './photoStorage.service.js';
import { photographMetadataSchema } from '../validators/submission.validator.js';

function assertEditablePhotoSubmission(submission, actor) {
  if (!submission) {
    throw new ApiError(404, 'Submission not found');
  }
  if (actor.role !== ROLES.ADMIN && String(submission.userId) !== String(actor._id)) {
    throw new ApiError(403, 'You are not authorized to access this submission');
  }
  if (String(submission.userId) !== String(actor._id)) {
    throw new ApiError(403, 'Only the owning unit representative may edit photographs');
  }
  if (!isEditableStatus(submission.submissionStatus)) {
    throw new ApiError(
      400,
      `Submission cannot be modified while in ${submission.submissionStatus} status`,
    );
  }
}

function validateMetadata(rawBody, partial = false) {
  const schema = partial ? photographMetadataSchema.partial() : photographMetadataSchema;
  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'metadata',
      message: issue.message,
    }));
    throw new ApiError(400, errors[0]?.message || 'Photograph metadata validation failed', errors);
  }
  return parsed.data;
}

async function inspectFilesOrThrow(files) {
  const inspections = await Promise.all(
    files.map((file) => inspectImageQuality(file.buffer, file.originalname)),
  );

  const failedErrors = [];
  inspections.forEach((result, idx) => {
    if (!result.valid) {
      for (const msg of result.errors) {
        failedErrors.push({
          field: `photos[${idx}]`,
          message: msg,
        });
      }
    }
  });

  if (failedErrors.length > 0) {
    throw new ApiError(400, failedErrors[0].message, failedErrors);
  }

  return inspections;
}

function buildPhotoPayload(inspection, uploaded) {
  return {
    originalFileUrl: uploaded.originalFileUrl,
    publicId: uploaded.publicId,
    fileSize: inspection.metadata.fileSize,
    mimeType: inspection.metadata.mimeType,
    width: inspection.metadata.width,
    height: inspection.metadata.height,
    dpiMetadata: inspection.metadata.dpiMetadata,
    qualityReport: {
      status: inspection.status,
      requiresAdminReview: inspection.requiresAdminReview,
      sharpnessScore: inspection.metadata.sharpnessScore,
      bytesPerPixel: inspection.metadata.bytesPerPixel,
      checks: inspection.checks,
    },
  };
}

async function uploadInspectedFiles(files, inspections, submissionId) {
  const uploadedFileIds = [];
  try {
    const uploads = [];
    for (let i = 0; i < files.length; i += 1) {
      const uploaded = await uploadPhotoToMongo(files[i].buffer, {
        submissionId,
        mimeType: inspections[i]?.metadata?.mimeType || files[i].mimetype,
        originalFileName: files[i].originalname,
      });
      uploadedFileIds.push(uploaded.publicId);
      uploads.push(buildPhotoPayload(inspections[i], uploaded));
    }
    return { uploads, uploadedPublicIds: uploadedFileIds };
  } catch (error) {
    await cleanupMongoPhotos(uploadedFileIds);
    throw error;
  }
}

export async function addUploadedPhotographEntry(submissionId, actor, rawBody, files = []) {
  const submission = await Submission.findById(submissionId);
  assertEditablePhotoSubmission(submission, actor);

  if (!Array.isArray(files) || files.length === 0) {
    throw new ApiError(400, 'At least one original photograph is required per entry.');
  }
  if (files.length > 2) {
    throw new ApiError(400, 'Maximum two original photographs are permitted per photograph entry.');
  }

  const metadata = validateMetadata(rawBody, false);
  const inspections = await inspectFilesOrThrow(files);
  const { uploads, uploadedPublicIds } = await uploadInspectedFiles(
    files,
    inspections,
    submissionId,
  );

  const primary = uploads[0];
  const secondary = uploads[1] ? [uploads[1]] : [];
  const anyScreenshot = inspections.some((r) => r.isScreenshotWarning);
  const allWarnings = inspections.flatMap((r) => r.warnings);

  const entryPayload = {
    ...metadata,
    ...primary,
    additionalOriginalFiles: secondary,
    isScreenshotWarning: anyScreenshot,
    reviewWarningNote:
      metadata.reviewWarningNote ||
      (allWarnings.length > 0 ? allWarnings.join(' ') : ''),
  };

  try {
    submission.photographs.push(entryPayload);
    await submission.save();
    return {
      item: submission.photographs[submission.photographs.length - 1],
      inspections,
    };
  } catch (error) {
    await cleanupMongoPhotos(uploadedPublicIds);
    throw error;
  }
}

export async function updateUploadedPhotographEntry(
  submissionId,
  itemId,
  actor,
  rawBody,
  files = [],
) {
  const submission = await Submission.findById(submissionId);
  assertEditablePhotoSubmission(submission, actor);

  const entry = submission.photographs.id(itemId);
  if (!entry) {
    throw new ApiError(404, 'Photograph entry not found');
  }

  const { replaceSlot, removeSecondaryPhoto, ...metaInput } = rawBody || {};
  const metadataUpdates =
    Object.keys(metaInput).length > 0 ? validateMetadata(metaInput, true) : {};

  let newUploads = [];
  let newUploadedPublicIds = [];
  let inspections = [];
  const oldPublicIdsToDelete = [];

  if (Array.isArray(files) && files.length > 0) {
    if (files.length > 2) {
      throw new ApiError(400, 'Maximum two original photographs are permitted per photograph entry.');
    }
    inspections = await inspectFilesOrThrow(files);
    const uploadResult = await uploadInspectedFiles(files, inspections, submissionId);
    newUploads = uploadResult.uploads;
    newUploadedPublicIds = uploadResult.uploadedPublicIds;
  }

  try {
    Object.assign(entry, metadataUpdates);

    if (newUploads.length === 2) {
      if (entry.publicId) oldPublicIdsToDelete.push(entry.publicId);
      if (entry.additionalOriginalFiles?.[0]?.publicId) {
        oldPublicIdsToDelete.push(entry.additionalOriginalFiles[0].publicId);
      }
      Object.assign(entry, newUploads[0]);
      entry.additionalOriginalFiles = [newUploads[1]];
    } else if (newUploads.length === 1) {
      const slot = String(replaceSlot);
      if (slot === '1') {
        if (entry.additionalOriginalFiles?.[0]?.publicId) {
          oldPublicIdsToDelete.push(entry.additionalOriginalFiles[0].publicId);
        }
        entry.additionalOriginalFiles = [newUploads[0]];
      } else {
        if (entry.publicId) oldPublicIdsToDelete.push(entry.publicId);
        Object.assign(entry, newUploads[0]);
      }
    }

    if (
      (removeSecondaryPhoto === true || removeSecondaryPhoto === 'true') &&
      newUploads.length < 2 &&
      String(replaceSlot) !== '1'
    ) {
      if (entry.additionalOriginalFiles?.[0]?.publicId) {
        oldPublicIdsToDelete.push(entry.additionalOriginalFiles[0].publicId);
      }
      entry.additionalOriginalFiles = [];
    }

    if (inspections.length > 0) {
      const anyScreenshot = inspections.some((r) => r.isScreenshotWarning);
      const warnings = inspections.flatMap((r) => r.warnings);
      entry.isScreenshotWarning = anyScreenshot;
      if (warnings.length > 0) {
        entry.reviewWarningNote = warnings.join(' ');
      }
    }

    await submission.save();
  } catch (error) {
    await cleanupMongoPhotos(newUploadedPublicIds);
    throw error;
  }

  await cleanupMongoPhotos(oldPublicIdsToDelete);

  return {
    item: entry,
    inspections,
  };
}

export async function removePhotographEntryWithCleanup(submissionId, itemId, actor) {
  const submission = await Submission.findById(submissionId);
  assertEditablePhotoSubmission(submission, actor);

  const entry = submission.photographs.id(itemId);
  if (!entry) {
    throw new ApiError(404, 'Photograph entry not found');
  }

  const publicIds = [
    entry.publicId,
    ...(entry.additionalOriginalFiles || []).map((f) => f.publicId),
  ];

  entry.deleteOne();
  await submission.save();
  await cleanupMongoPhotos(publicIds);

  return { deletedId: itemId };
}

export async function getAuthorizedPhotoFile(fileId, actor) {
  const { file, stream } = await getPhotoFromMongo(fileId);

  if (actor.role !== ROLES.ADMIN) {
    const submissionId = file.metadata?.submissionId;
    const submission = submissionId
      ? await Submission.findById(submissionId).select('userId sectorAdminId designatedCategory')
      : await Submission.findOne({
          $or: [
            { 'photographs.publicId': String(file._id) },
            { 'photographs.additionalOriginalFiles.publicId': String(file._id) },
            { 'events.photographs.publicId': String(file._id) },
            { 'events.photographs.additionalOriginalFiles.publicId': String(file._id) },
            { 'achievements.photographs.publicId': String(file._id) },
            { 'achievements.photographs.additionalOriginalFiles.publicId': String(file._id) },
          ],
        }).select('userId sectorAdminId designatedCategory');

    const isOwner = submission && String(submission.userId) === String(actor._id);
    const isAssignedSectorAdmin =
      submission &&
      actor.role === ROLES.SECTOR_ADMIN &&
      String(submission.sectorAdminId) === String(actor._id) &&
      submission.designatedCategory === actor.designatedCategory;
    if (!submission || (!isOwner && !isAssignedSectorAdmin)) {
      stream.destroy();
      throw new ApiError(403, 'You are not authorized to access this photograph');
    }
  }

  return { file, stream };
}
