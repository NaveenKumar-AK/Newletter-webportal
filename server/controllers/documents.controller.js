import { getSubmissionForActor, updateSupportingData } from '../services/submission.service.js';
import {
  addChartEntry,
  addStatisticalRow,
  getAuthorizedDocumentDownload,
  getAuthorizedDocumentFile,
  removeChartEntry,
  removeStatisticalFile,
  removeStatisticalRow,
  removeWordDocument,
  setSupportingDataOption,
  uploadStatisticalFile,
  uploadWordDocument,
} from '../services/document.service.js';
import { streamGridFsFileToResponse } from '../services/gridfsStorage.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const getSubmissionDocuments = asyncHandler(async (req, res) => {
  const submission = await getSubmissionForActor(req.params.submissionId, req.user);
  return sendSuccess(res, {
    message: 'Submission documents retrieved',
    data: {
      wordDocument: submission.wordDocument,
      supportingDataOption: submission.supportingDataOption,
      statisticalTables: submission.statisticalTables,
      statisticalFile: submission.statisticalFile,
      chartEntries: submission.chartEntries,
      supportingData: submission.supportingData,
    },
  });
});

export const uploadWordDoc = asyncHandler(async (req, res) => {
  const result = await uploadWordDocument(req.params.submissionId, req.user, req.file);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Word document uploaded and validated',
    data: result,
  });
});

export const deleteWordDoc = asyncHandler(async (req, res) => {
  const result = await removeWordDocument(req.params.submissionId, req.user);
  return sendSuccess(res, {
    message: 'Word document removed',
    data: result,
  });
});

export const updateSupportingOption = asyncHandler(async (req, res) => {
  const supportingDataOption = await setSupportingDataOption(
    req.params.submissionId,
    req.user,
    req.body.supportingDataOption,
  );
  return sendSuccess(res, {
    message: 'Supporting data option updated',
    data: { supportingDataOption },
  });
});

export const createStatisticalRow = asyncHandler(async (req, res) => {
  const row = await addStatisticalRow(req.params.submissionId, req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Statistical entry added',
    data: { row },
  });
});

export const deleteStatisticalRow = asyncHandler(async (req, res) => {
  const result = await removeStatisticalRow(
    req.params.submissionId,
    req.params.rowId,
    req.user,
  );
  return sendSuccess(res, {
    message: 'Statistical entry removed',
    data: result,
  });
});

export const uploadStatsFile = asyncHandler(async (req, res) => {
  const statisticalFile = await uploadStatisticalFile(
    req.params.submissionId,
    req.user,
    req.file,
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Statistical source file uploaded',
    data: { statisticalFile },
  });
});

export const deleteStatsFile = asyncHandler(async (req, res) => {
  const result = await removeStatisticalFile(req.params.submissionId, req.user);
  return sendSuccess(res, {
    message: 'Statistical source file removed',
    data: result,
  });
});

export const createChart = asyncHandler(async (req, res) => {
  const chart = await addChartEntry(
    req.params.submissionId,
    req.user,
    req.body,
    req.file,
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Chart data entry and Excel source saved',
    data: { chart },
  });
});

export const deleteChart = asyncHandler(async (req, res) => {
  const result = await removeChartEntry(
    req.params.submissionId,
    req.params.chartId,
    req.user,
  );
  return sendSuccess(res, {
    message: 'Chart entry removed',
    data: result,
  });
});

export const downloadDocumentMeta = asyncHandler(async (req, res) => {
  const download = await getAuthorizedDocumentDownload(
    req.params.submissionId,
    req.user,
    req.params.assetType,
    req.query.itemId,
    req.query.slot,
    req.query.parentType,
    req.query.parentId,
  );
  return sendSuccess(res, {
    message: 'Authorized download link retrieved',
    data: { download },
  });
});

export const streamDocumentFile = asyncHandler(async (req, res, next) => {
  const { file, stream } = await getAuthorizedDocumentFile(req.params.fileId, req.user);
  return streamGridFsFileToResponse(req, res, next, {
    file,
    stream,
    defaultName: 'document',
    defaultDisposition: 'attachment',
  });
});

export const saveSupportingData = asyncHandler(async (req, res) => {
  const supportingData = await updateSupportingData(
    req.params.submissionId,
    req.user,
    req.body,
  );
  return sendSuccess(res, {
    message: 'Supporting statistical data metadata saved',
    data: { supportingData },
  });
});
