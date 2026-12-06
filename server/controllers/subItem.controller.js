import {
  addSubmissionSubItem,
  removeSubmissionSubItem,
  updateSubmissionSubItem,
} from '../services/submission.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * Factory creating standardized CRUD handlers for embedded Submission arrays.
 */
export function createSubItemController(fieldName, itemLabel) {
  return {
    add: asyncHandler(async (req, res) => {
      const item = await addSubmissionSubItem(
        req.params.submissionId,
        req.user,
        fieldName,
        req.body,
      );
      return sendSuccess(res, {
        statusCode: 201,
        message: `${itemLabel} added to submission`,
        data: { item },
      });
    }),

    update: asyncHandler(async (req, res) => {
      const item = await updateSubmissionSubItem(
        req.params.submissionId,
        req.params.itemId,
        req.user,
        fieldName,
        req.body,
      );
      return sendSuccess(res, {
        message: `${itemLabel} updated`,
        data: { item },
      });
    }),

    remove: asyncHandler(async (req, res) => {
      const result = await removeSubmissionSubItem(
        req.params.submissionId,
        req.params.itemId,
        req.user,
        fieldName,
      );
      return sendSuccess(res, {
        message: `${itemLabel} removed from submission`,
        data: result,
      });
    }),
  };
}
