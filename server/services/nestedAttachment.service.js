import { Submission } from '../models/Submission.js';
import { ROLES } from '../constants/submissionStatus.js';
import { ApiError } from '../utils/ApiError.js';
import { isEditableStatus } from './submissionWorkflow.service.js';
import { inspectImageQuality } from './imageQuality.service.js';
import { cleanupMongoPhotos, uploadPhotoToMongo } from './photoStorage.service.js';
import { inspectExcelWorkbook, inspectRelatedDocument } from './documentValidation.service.js';
import {
  cleanupGridFsFiles,
  deleteFileFromGridFs,
  uploadBufferToGridFs,
} from './gridfsStorage.service.js';
import {
  chartEntryInputSchema,
  eventPhotographMetadataSchema,
  photographMetadataSchema,
  relatedDocumentMetadataSchema,
} from '../validators/submission.validator.js';

const DOCUMENT_BUCKET_NAME = 'documents';
const ALLOWED_COLLECTIONS = new Set(['events', 'achievements']);

function assertValidCollection(collection) {
  if (!ALLOWED_COLLECTIONS.has(collection)) {
    throw new ApiError(400, `Unsupported parent collection: ${collection}`);
  }
}

function assertUserEditableSubmission(submission, actor) {
  if (!submission) {
    throw new ApiError(404, 'Submission not found');
  }
  if (actor.role !== ROLES.ADMIN && String(submission.userId) !== String(actor._id)) {
    throw new ApiError(403, 'You are not authorized to access this submission');
  }
  if (String(submission.userId) !== String(actor._id)) {
    throw new ApiError(403, 'Only the owning unit representative may modify attachments');
  }
  if (!isEditableStatus(submission.submissionStatus)) {
    throw new ApiError(
      400,
      `Submission cannot be modified while in ${submission.submissionStatus} status`,
    );
  }
}

function getParentItemOrThrow(submission, collection, itemId) {
  assertValidCollection(collection);
  const parentItem = submission[collection]?.id(itemId);
  if (!parentItem) {
    const label = collection === 'events' ? 'Event' : 'Achievement';
    throw new ApiError(404, `${label} not found in submission`);
  }
  return parentItem;
}

function validateZod(schema, rawBody, fallbackMessage) {
  const parsed = schema.safeParse(rawBody || {});
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    throw new ApiError(400, errors[0]?.message || fallbackMessage, errors);
  }
  return parsed.data;
}

async function inspectAndUploadPhotos(files, submissionId, collection, itemId) {
  const inspections = await Promise.all(
    files.map((file) => inspectImageQuality(file.buffer, file.originalname)),
  );

  const failedErrors = [];
  inspections.forEach((result, idx) => {
    if (!result.valid) {
      for (const msg of result.errors) {
        failedErrors.push({ field: `photos[${idx}]`, message: msg });
      }
    }
  });
  if (failedErrors.length > 0) {
    throw new ApiError(400, failedErrors[0].message, failedErrors);
  }

  const uploadedPublicIds = [];
  try {
    const uploads = [];
    for (let i = 0; i < files.length; i += 1) {
      const uploaded = await uploadPhotoToMongo(files[i].buffer, {
        submissionId,
        mimeType: inspections[i]?.metadata?.mimeType || files[i].mimetype,
        originalFileName: files[i].originalname,
      });
      uploadedPublicIds.push(uploaded.publicId);
      uploads.push({
        originalFileUrl: uploaded.originalFileUrl,
        publicId: uploaded.publicId,
        fileSize: inspections[i].metadata.fileSize,
        mimeType: inspections[i].metadata.mimeType,
        width: inspections[i].metadata.width,
        height: inspections[i].metadata.height,
        dpiMetadata: inspections[i].metadata.dpiMetadata,
        qualityReport: {
          status: inspections[i].status,
          requiresAdminReview: inspections[i].requiresAdminReview,
          sharpnessScore: inspections[i].metadata.sharpnessScore,
          bytesPerPixel: inspections[i].metadata.bytesPerPixel,
          checks: inspections[i].checks,
        },
        parentType: collection,
        parentId: itemId,
      });
    }
    return { uploads, uploadedPublicIds, inspections };
  } catch (error) {
    await cleanupMongoPhotos(uploadedPublicIds);
    throw error;
  }
}

export async function addNestedPhotograph(
  submissionId,
  collection,
  itemId,
  actor,
  rawBody,
  files = [],
) {
  assertValidCollection(collection);
  const submission = await Submission.findById(submissionId);
  assertUserEditableSubmission(submission, actor);
  const parentItem = getParentItemOrThrow(submission, collection, itemId);

  if (!Array.isArray(files) || files.length === 0) {
    throw new ApiError(400, 'At least one original photograph is required per entry.');
  }
  if (files.length > 2) {
    throw new ApiError(400, 'Maximum two original photographs are permitted per photograph entry.');
  }

  const metaSchema =
    collection === 'events' ? eventPhotographMetadataSchema : photographMetadataSchema;
  const metadata = validateZod(metaSchema, rawBody, 'Photograph metadata validation failed');

  const { uploads, uploadedPublicIds, inspections } = await inspectAndUploadPhotos(
    files,
    submissionId,
    collection,
    itemId,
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
      metadata.reviewWarningNote || (allWarnings.length > 0 ? allWarnings.join(' ') : ''),
  };

  try {
    parentItem.photographs.push(entryPayload);
    await submission.save();
    return {
      item: parentItem.photographs[parentItem.photographs.length - 1],
      inspections,
    };
  } catch (error) {
    await cleanupMongoPhotos(uploadedPublicIds);
    throw error;
  }
}

export async function updateNestedPhotograph(
  submissionId,
  collection,
  itemId,
  photoId,
  actor,
  rawBody,
  files = [],
) {
  assertValidCollection(collection);
  const submission = await Submission.findById(submissionId);
  assertUserEditableSubmission(submission, actor);
  const parentItem = getParentItemOrThrow(submission, collection, itemId);

  const entry = parentItem.photographs.id(photoId);
  if (!entry) {
    throw new ApiError(404, 'Photograph entry not found');
  }

  const { replaceSlot, removeSecondaryPhoto, ...metaInput } = rawBody || {};
  const metaSchema =
    collection === 'events'
      ? eventPhotographMetadataSchema.partial()
      : photographMetadataSchema.partial();
  const metadataUpdates =
    Object.keys(metaInput).length > 0
      ? validateZod(metaSchema, metaInput, 'Photograph metadata validation failed')
      : {};

  let newUploads = [];
  let newUploadedPublicIds = [];
  let inspections = [];
  const oldPublicIdsToDelete = [];

  if (Array.isArray(files) && files.length > 0) {
    if (files.length > 2) {
      throw new ApiError(400, 'Maximum two original photographs are permitted per photograph entry.');
    }
    const result = await inspectAndUploadPhotos(files, submissionId, collection, itemId);
    newUploads = result.uploads;
    newUploadedPublicIds = result.uploadedPublicIds;
    inspections = result.inspections;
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
      entry.isScreenshotWarning = inspections.some((r) => r.isScreenshotWarning);
      const warnings = inspections.flatMap((r) => r.warnings);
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

  return { item: entry, inspections };
}

export async function removeNestedPhotograph(submissionId, collection, itemId, photoId, actor) {
  assertValidCollection(collection);
  const submission = await Submission.findById(submissionId);
  assertUserEditableSubmission(submission, actor);
  const parentItem = getParentItemOrThrow(submission, collection, itemId);

  const entry = parentItem.photographs.id(photoId);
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

  return { deletedId: photoId };
}

export async function addNestedDocument(
  submissionId,
  collection,
  itemId,
  actor,
  rawBody,
  file,
) {
  assertValidCollection(collection);
  const submission = await Submission.findById(submissionId);
  assertUserEditableSubmission(submission, actor);
  const parentItem = getParentItemOrThrow(submission, collection, itemId);

  if (!file) {
    throw new ApiError(400, 'Please select a document (.docx, .xlsx, .xls, or .pdf) to upload.');
  }

  const meta = validateZod(relatedDocumentMetadataSchema, rawBody, 'Invalid document metadata');
  const inspection = await inspectRelatedDocument(
    file.buffer,
    file.originalname,
    file.mimetype,
  );
  if (!inspection.valid) {
    throw new ApiError(
      400,
      inspection.errors[0],
      inspection.errors.map((m) => ({ field: 'file', message: m })),
    );
  }

  const uploaded = await uploadBufferToGridFs(DOCUMENT_BUCKET_NAME, file.buffer, {
    urlPrefix: '/api/documents/file',
    submissionId,
    subfolder: `${collection}-documents`,
    mimeType: inspection.metadata.mimeType,
    originalFileName: file.originalname,
  });

  try {
    parentItem.documents.push({
      title: meta.title || file.originalname,
      ...inspection.metadata,
      fileUrl: uploaded.fileUrl,
      publicId: uploaded.publicId,
      warnings: inspection.warnings || [],
      uploadedAt: new Date(),
    });
    await submission.save();
    return {
      document: parentItem.documents[parentItem.documents.length - 1],
      inspection,
    };
  } catch (error) {
    await cleanupGridFsFiles(DOCUMENT_BUCKET_NAME, [uploaded.publicId]);
    throw error;
  }
}

export async function removeNestedDocument(submissionId, collection, itemId, docId, actor) {
  assertValidCollection(collection);
  const submission = await Submission.findById(submissionId);
  assertUserEditableSubmission(submission, actor);
  const parentItem = getParentItemOrThrow(submission, collection, itemId);

  const doc = parentItem.documents.id(docId);
  if (!doc) {
    throw new ApiError(404, 'Document not found');
  }

  const publicId = doc.publicId;
  doc.deleteOne();
  await submission.save();

  if (publicId) {
    await deleteFileFromGridFs(DOCUMENT_BUCKET_NAME, publicId);
  }

  return { deletedId: docId };
}

export async function addNestedChart(
  submissionId,
  collection,
  itemId,
  actor,
  rawBody,
  file = null,
) {
  assertValidCollection(collection);
  const submission = await Submission.findById(submissionId);
  assertUserEditableSubmission(submission, actor);
  const parentItem = getParentItemOrThrow(submission, collection, itemId);

  const parsed = validateZod(chartEntryInputSchema, rawBody, 'Chart metadata validation failed');

  if (!parsed.chartTitle && !file && !parsed.chartCategory) {
    throw new ApiError(
      400,
      'Provide a chart title, topic, or upload an Excel source file to save a chart entry.',
    );
  }

  let excelFile = null;
  let uploadedPublicId = null;

  if (file) {
    const inspection = await inspectExcelWorkbook(
      file.buffer,
      file.originalname,
      file.mimetype,
    );
    if (!inspection.valid) {
      throw new ApiError(400, inspection.errors[0]);
    }
    const uploaded = await uploadBufferToGridFs(DOCUMENT_BUCKET_NAME, file.buffer, {
      urlPrefix: '/api/documents/file',
      submissionId,
      subfolder: `${collection}-charts`,
      mimeType: inspection.metadata.mimeType,
      originalFileName: file.originalname,
    });
    uploadedPublicId = uploaded.publicId;
    excelFile = {
      originalFileName: inspection.metadata.originalFileName,
      mimeType: inspection.metadata.mimeType,
      fileSize: inspection.metadata.fileSize,
      fileUrl: uploaded.fileUrl,
      publicId: uploaded.publicId,
      uploadedAt: new Date(),
    };
  }

  try {
    parentItem.charts.push({
      ...parsed,
      excelFile,
    });
    await submission.save();
    return parentItem.charts[parentItem.charts.length - 1];
  } catch (error) {
    if (uploadedPublicId) {
      await cleanupGridFsFiles(DOCUMENT_BUCKET_NAME, [uploadedPublicId]);
    }
    throw error;
  }
}

export async function removeNestedChart(submissionId, collection, itemId, chartId, actor) {
  assertValidCollection(collection);
  const submission = await Submission.findById(submissionId);
  assertUserEditableSubmission(submission, actor);
  const parentItem = getParentItemOrThrow(submission, collection, itemId);

  const chart = parentItem.charts.id(chartId);
  if (!chart) {
    throw new ApiError(404, 'Chart entry not found');
  }

  const publicId = chart.excelFile?.publicId;
  chart.deleteOne();
  await submission.save();

  if (publicId) {
    await deleteFileFromGridFs(DOCUMENT_BUCKET_NAME, publicId);
  }

  return { deletedId: chartId };
}

/**
 * Collects all GridFS photo & document IDs belonging to an Event or Achievement
 * and removes them safely from MongoDB GridFS.
 */
export async function cleanupParentItemAssets(item) {
  if (!item) return;

  const photoIds = [];
  for (const photo of item.photographs || []) {
    if (photo.publicId) photoIds.push(photo.publicId);
    for (const extra of photo.additionalOriginalFiles || []) {
      if (extra.publicId) photoIds.push(extra.publicId);
    }
  }

  const docIds = [];
  for (const doc of item.documents || []) {
    if (doc.publicId) docIds.push(doc.publicId);
  }
  for (const chart of item.charts || []) {
    if (chart.excelFile?.publicId) docIds.push(chart.excelFile.publicId);
  }

  await Promise.all([
    photoIds.length > 0 ? cleanupMongoPhotos(photoIds) : Promise.resolve(),
    docIds.length > 0 ? cleanupGridFsFiles(DOCUMENT_BUCKET_NAME, docIds) : Promise.resolve(),
  ]);
}
