import { inspectImageQuality } from '../services/imageQuality.service.js';
import {
  addUploadedPhotographEntry,
  getAuthorizedPhotoFile,
  removePhotographEntryWithCleanup,
  updateUploadedPhotographEntry,
} from '../services/photograph.service.js';
import { streamGridFsFileToResponse } from '../services/gridfsStorage.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { ApiError } from '../utils/ApiError.js';

export const inspectPhotograph = asyncHandler(async (req, res) => {
  const file = req.files?.[0];
  if (!file) {
    throw new ApiError(400, 'Please select an image file to inspect.');
  }

  const inspection = await inspectImageQuality(file.buffer, file.originalname);
  return sendSuccess(res, {
    statusCode: inspection.valid ? 200 : 400,
    message: inspection.valid
      ? 'Image inspection completed'
      : inspection.errors[0] || 'Image failed quality validation',
    data: { inspection },
  });
});

export const uploadPhotographEntry = asyncHandler(async (req, res) => {
  const { item, inspections } = await addUploadedPhotographEntry(
    req.params.submissionId,
    req.user,
    req.body,
    req.files,
  );

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Photograph entry validated and uploaded successfully',
    data: { item, inspections },
  });
});

export const updateUploadedPhotograph = asyncHandler(async (req, res) => {
  const { item, inspections } = await updateUploadedPhotographEntry(
    req.params.submissionId,
    req.params.itemId,
    req.user,
    req.body,
    req.files,
  );

  return sendSuccess(res, {
    message: 'Photograph entry updated successfully',
    data: { item, inspections },
  });
});

export const deletePhotographEntry = asyncHandler(async (req, res) => {
  const result = await removePhotographEntryWithCleanup(
    req.params.submissionId,
    req.params.itemId,
    req.user,
  );

  return sendSuccess(res, {
    message: 'Photograph entry and stored assets removed',
    data: result,
  });
});

export const streamPhotographFile = asyncHandler(async (req, res, next) => {
  const { file, stream } = await getAuthorizedPhotoFile(req.params.fileId, req.user);
  return streamGridFsFileToResponse(req, res, next, {
    file,
    stream,
    defaultName: 'photograph',
    defaultDisposition: 'inline',
  });
});
