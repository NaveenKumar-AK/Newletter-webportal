import { Submission } from '../models/Submission.js';
import { ROLES } from '../constants/submissionStatus.js';
import { ApiError } from '../utils/ApiError.js';
import { isEditableStatus } from './submissionWorkflow.service.js';
import {
  inspectDocxDocument,
  inspectExcelWorkbook,
  inspectStatisticalSourceFile,
} from './documentValidation.service.js';
import {
  cleanupGridFsFiles,
  deleteFileFromGridFs,
  getFileFromGridFs,
  uploadBufferToGridFs,
} from './gridfsStorage.service.js';
import {
  chartEntryInputSchema,
  statisticalRowInputSchema,
} from '../validators/submission.validator.js';

const DOCUMENT_BUCKET_NAME = 'documents';

function uploadDocumentToMongo(buffer, { submissionId, subfolder, mimeType, originalFileName }) {
  return uploadBufferToGridFs(DOCUMENT_BUCKET_NAME, buffer, {
    urlPrefix: '/api/documents/file',
    submissionId,
    subfolder,
    mimeType,
    originalFileName,
  });
}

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

function assertEditableDocumentSubmission(submission, actor) {
  assertSubmissionAccess(submission, actor);
  if (String(submission.userId) !== String(actor._id)) {
    throw new ApiError(403, 'Only the owning unit representative may modify submission files');
  }
  if (!isEditableStatus(submission.submissionStatus)) {
    throw new ApiError(
      400,
      `Submission cannot be modified while in ${submission.submissionStatus} status`,
    );
  }
}

export async function uploadWordDocument(submissionId, actor, file) {
  const submission = await Submission.findById(submissionId);
  assertEditableDocumentSubmission(submission, actor);

  if (!file) {
    throw new ApiError(400, 'Please select a .docx Word document to upload.');
  }

  const inspection = await inspectDocxDocument(
    file.buffer,
    file.originalname,
    file.mimetype,
  );
  if (!inspection.valid) {
    throw new ApiError(400, inspection.errors[0], inspection.errors.map((m) => ({
      field: 'file',
      message: m,
    })));
  }

  const uploaded = await uploadDocumentToMongo(file.buffer, {
    submissionId,
    subfolder: 'word-documents',
    mimeType: inspection.metadata.mimeType,
    originalFileName: file.originalname,
  });

  const previousPublicId = submission.wordDocument?.publicId;

  try {
    submission.wordDocument = {
      ...inspection.metadata,
      fileUrl: uploaded.fileUrl,
      publicId: uploaded.publicId,
      warnings: inspection.warnings,
      uploadedAt: new Date(),
    };
    await submission.save();
  } catch (error) {
    await cleanupGridFsFiles(DOCUMENT_BUCKET_NAME, [uploaded.publicId]);
    throw error;
  }

  if (previousPublicId && previousPublicId !== uploaded.publicId) {
    await deleteFileFromGridFs(DOCUMENT_BUCKET_NAME, previousPublicId);
  }

  return {
    wordDocument: submission.wordDocument,
    inspection,
  };
}

export async function removeWordDocument(submissionId, actor) {
  const submission = await Submission.findById(submissionId);
  assertEditableDocumentSubmission(submission, actor);

  const previousPublicId = submission.wordDocument?.publicId;
  submission.wordDocument = null;
  await submission.save();

  if (previousPublicId) {
    await deleteFileFromGridFs(DOCUMENT_BUCKET_NAME, previousPublicId);
  }

  return { removed: true };
}

export async function setSupportingDataOption(submissionId, actor, supportingDataOption) {
  const submission = await Submission.findById(submissionId);
  assertEditableDocumentSubmission(submission, actor);

  submission.supportingDataOption = supportingDataOption;
  await submission.save();
  return submission.supportingDataOption;
}

export async function addStatisticalRow(submissionId, actor, rawBody) {
  const submission = await Submission.findById(submissionId);
  assertEditableDocumentSubmission(submission, actor);

  const parsed = statisticalRowInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw new ApiError(400, errors[0]?.message || 'Invalid statistical data row', errors);
  }

  submission.statisticalTables.push(parsed.data);
  await submission.save();
  return submission.statisticalTables[submission.statisticalTables.length - 1];
}

export async function removeStatisticalRow(submissionId, rowId, actor) {
  const submission = await Submission.findById(submissionId);
  assertEditableDocumentSubmission(submission, actor);

  const row = submission.statisticalTables.id(rowId);
  if (!row) {
    throw new ApiError(404, 'Statistical entry not found');
  }

  row.deleteOne();
  await submission.save();
  return { deletedId: rowId };
}

export async function uploadStatisticalFile(submissionId, actor, file) {
  const submission = await Submission.findById(submissionId);
  assertEditableDocumentSubmission(submission, actor);

  if (!file) {
    throw new ApiError(400, 'Please select a Word (.docx) or Excel (.xlsx / .xls) file.');
  }

  const inspection = await inspectStatisticalSourceFile(
    file.buffer,
    file.originalname,
    file.mimetype,
  );
  if (!inspection.valid) {
    throw new ApiError(400, inspection.errors[0]);
  }

  const uploaded = await uploadDocumentToMongo(file.buffer, {
    submissionId,
    subfolder: 'statistical-files',
    mimeType: inspection.metadata.mimeType,
    originalFileName: file.originalname,
  });

  const previousPublicId = submission.statisticalFile?.publicId;

  try {
    submission.statisticalFile = {
      originalFileName: inspection.metadata.originalFileName,
      mimeType: inspection.metadata.mimeType,
      fileSize: inspection.metadata.fileSize,
      fileUrl: uploaded.fileUrl,
      publicId: uploaded.publicId,
      uploadedAt: new Date(),
    };
    await submission.save();
  } catch (error) {
    await cleanupGridFsFiles(DOCUMENT_BUCKET_NAME, [uploaded.publicId]);
    throw error;
  }

  if (previousPublicId && previousPublicId !== uploaded.publicId) {
    await deleteFileFromGridFs(DOCUMENT_BUCKET_NAME, previousPublicId);
  }

  return submission.statisticalFile;
}

export async function removeStatisticalFile(submissionId, actor) {
  const submission = await Submission.findById(submissionId);
  assertEditableDocumentSubmission(submission, actor);

  const previousPublicId = submission.statisticalFile?.publicId;
  submission.statisticalFile = null;
  await submission.save();

  if (previousPublicId) {
    await deleteFileFromGridFs(DOCUMENT_BUCKET_NAME, previousPublicId);
  }

  return { removed: true };
}

export async function addChartEntry(submissionId, actor, rawBody, file) {
  const submission = await Submission.findById(submissionId);
  assertEditableDocumentSubmission(submission, actor);

  const parsed = chartEntryInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw new ApiError(400, errors[0]?.message || 'Chart metadata validation failed', errors);
  }

  if (!file) {
    throw new ApiError(400, 'Editable Excel source data (.xlsx or .xls) is required for charts.');
  }

  const inspection = await inspectExcelWorkbook(
    file.buffer,
    file.originalname,
    file.mimetype,
  );
  if (!inspection.valid) {
    throw new ApiError(400, inspection.errors[0]);
  }

  const uploaded = await uploadDocumentToMongo(file.buffer, {
    submissionId,
    subfolder: 'chart-data',
    mimeType: inspection.metadata.mimeType,
    originalFileName: file.originalname,
  });

  try {
    submission.chartEntries.push({
      ...parsed.data,
      excelFile: {
        originalFileName: inspection.metadata.originalFileName,
        mimeType: inspection.metadata.mimeType,
        fileSize: inspection.metadata.fileSize,
        fileUrl: uploaded.fileUrl,
        publicId: uploaded.publicId,
        uploadedAt: new Date(),
      },
    });
    await submission.save();
    return submission.chartEntries[submission.chartEntries.length - 1];
  } catch (error) {
    await cleanupGridFsFiles(DOCUMENT_BUCKET_NAME, [uploaded.publicId]);
    throw error;
  }
}

export async function removeChartEntry(submissionId, chartId, actor) {
  const submission = await Submission.findById(submissionId);
  assertEditableDocumentSubmission(submission, actor);

  const chart = submission.chartEntries.id(chartId);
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

export async function getAuthorizedDocumentDownload(
  submissionId,
  actor,
  assetType,
  itemId,
  slot = '0',
  parentType = null,
  parentId = null,
) {
  const submission = await Submission.findById(submissionId);
  assertSubmissionAccess(submission, actor);

  const parentCollection =
    parentType === 'event' || parentType === 'events'
      ? 'events'
      : parentType === 'achievement' || parentType === 'achievements'
        ? 'achievements'
        : null;
  const parentItem =
    parentCollection && parentId ? submission[parentCollection]?.id(parentId) : null;

  let asset = null;
  if (assetType === 'word') {
    asset = submission.wordDocument;
  } else if (assetType === 'statistical') {
    asset = submission.statisticalFile;
  } else if (assetType === 'document' && parentItem && itemId) {
    asset = parentItem.documents?.id(itemId) || null;
  } else if (assetType === 'chart' && itemId) {
    const chart = parentItem
      ? parentItem.charts?.id(itemId)
      : submission.chartEntries?.id(itemId);
    asset = chart?.excelFile || null;
  } else if (assetType === 'photograph' && itemId) {
    const photo = parentItem
      ? parentItem.photographs?.id(itemId)
      : submission.photographs?.id(itemId);
    if (photo) {
      const target =
        String(slot) === '1' && photo.additionalOriginalFiles?.[0]?.originalFileUrl
          ? photo.additionalOriginalFiles[0]
          : photo.originalFileUrl
            ? photo
            : null;
      if (target) {
        const slotNum = String(slot) === '1' && photo.additionalOriginalFiles?.[0]?.originalFileUrl ? 2 : 1;
        const ext = target.mimeType === 'image/png' ? 'png' : 'jpg';
        const baseName = `${photo.title || 'photograph'}-${slotNum}`.replace(/[^a-z0-9._-]+/gi, '_');
        const downloadUrl = target.originalFileUrl.startsWith('/api/photographs/file/')
          ? `${target.originalFileUrl}?download=1`
          : target.originalFileUrl;
        asset = {
          originalFileName: `${baseName}.${ext}`,
          fileUrl: downloadUrl,
          mimeType: target.mimeType,
          fileSize: target.fileSize,
          width: target.width,
          height: target.height,
        };
      }
    }
  }

  if (!asset) {
    throw new ApiError(404, 'Requested document file not found');
  }

  const resolvedUrl =
    asset.fileUrl.startsWith('/api/documents/file/') && !asset.fileUrl.includes('?')
      ? `${asset.fileUrl}?download=1`
      : asset.fileUrl;

  return {
    originalFileName: asset.originalFileName,
    fileUrl: resolvedUrl,
    mimeType: asset.mimeType,
    fileSize: asset.fileSize,
    ...(asset.width ? { width: asset.width } : {}),
    ...(asset.height ? { height: asset.height } : {}),
  };
}

export async function getAuthorizedDocumentFile(fileId, actor) {
  const { file, stream } = await getFileFromGridFs(DOCUMENT_BUCKET_NAME, fileId);

  if (actor.role !== ROLES.ADMIN) {
    const submissionId = file.metadata?.submissionId;
    const submission = submissionId
      ? await Submission.findById(submissionId).select('userId sectorAdminId designatedCategory')
      : await Submission.findOne({
          $or: [
            { 'wordDocument.publicId': String(file._id) },
            { 'statisticalFile.publicId': String(file._id) },
            { 'chartEntries.excelFile.publicId': String(file._id) },
            { 'events.documents.publicId': String(file._id) },
            { 'events.charts.excelFile.publicId': String(file._id) },
            { 'achievements.documents.publicId': String(file._id) },
            { 'achievements.charts.excelFile.publicId': String(file._id) },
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
      throw new ApiError(403, 'You are not authorized to access this document');
    }
  }

  return { file, stream };
}
