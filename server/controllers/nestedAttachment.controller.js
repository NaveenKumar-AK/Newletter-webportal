import {
  addNestedChart,
  addNestedDocument,
  addNestedPhotograph,
  removeNestedChart,
  removeNestedDocument,
  removeNestedPhotograph,
  updateNestedPhotograph,
} from '../services/nestedAttachment.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createNestedAttachmentController(collection) {
  return {
    uploadPhoto: asyncHandler(async (req, res) => {
      const { item, inspections } = await addNestedPhotograph(
        req.params.submissionId,
        collection,
        req.params.itemId,
        req.user,
        req.body,
        req.files,
      );
      return sendSuccess(res, {
        statusCode: 201,
        message: 'Photograph entry validated and uploaded successfully',
        data: { item, inspections },
      });
    }),

    updatePhoto: asyncHandler(async (req, res) => {
      const { item, inspections } = await updateNestedPhotograph(
        req.params.submissionId,
        collection,
        req.params.itemId,
        req.params.photoId,
        req.user,
        req.body,
        req.files,
      );
      return sendSuccess(res, {
        message: 'Photograph entry updated successfully',
        data: { item, inspections },
      });
    }),

    deletePhoto: asyncHandler(async (req, res) => {
      const result = await removeNestedPhotograph(
        req.params.submissionId,
        collection,
        req.params.itemId,
        req.params.photoId,
        req.user,
      );
      return sendSuccess(res, {
        message: 'Photograph entry and stored assets removed',
        data: result,
      });
    }),

    uploadDocument: asyncHandler(async (req, res) => {
      const result = await addNestedDocument(
        req.params.submissionId,
        collection,
        req.params.itemId,
        req.user,
        req.body,
        req.file,
      );
      return sendSuccess(res, {
        statusCode: 201,
        message: 'Related document uploaded and validated',
        data: result,
      });
    }),

    deleteDocument: asyncHandler(async (req, res) => {
      const result = await removeNestedDocument(
        req.params.submissionId,
        collection,
        req.params.itemId,
        req.params.docId,
        req.user,
      );
      return sendSuccess(res, {
        message: 'Related document removed',
        data: result,
      });
    }),

    createChart: asyncHandler(async (req, res) => {
      const chart = await addNestedChart(
        req.params.submissionId,
        collection,
        req.params.itemId,
        req.user,
        req.body,
        req.file,
      );
      return sendSuccess(res, {
        statusCode: 201,
        message: 'Chart entry saved',
        data: { chart },
      });
    }),

    deleteChart: asyncHandler(async (req, res) => {
      const result = await removeNestedChart(
        req.params.submissionId,
        collection,
        req.params.itemId,
        req.params.chartId,
        req.user,
      );
      return sendSuccess(res, {
        message: 'Chart entry removed',
        data: result,
      });
    }),
  };
}
