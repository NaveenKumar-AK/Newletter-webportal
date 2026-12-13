import {
  getAdminDashboardStats,
  getSubmissionReviewLogs,
  getSubmissionVersions,
  listAllSubmissionsForAdmin,
  reviewSubmission,
} from '../services/review.service.js';
import {
  buildSubmissionValidationSummary,
  getSubmissionForActor,
} from '../services/submission.service.js';
import { listUsers, updateUserAccountStatus } from '../services/user.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const getDashboardStats = asyncHandler(async (req, res) => {
  const stats = await getAdminDashboardStats(req.query);
  return sendSuccess(res, {
    message: 'Admin dashboard statistics retrieved',
    data: { stats },
  });
});

export const listSubmissions = asyncHandler(async (req, res) => {
  const result = await listAllSubmissionsForAdmin(req.query);
  return sendSuccess(res, {
    message: 'All submissions retrieved for review',
    data: result,
  });
});

export const getSubmissionById = asyncHandler(async (req, res) => {
  const submission = await getSubmissionForActor(req.params.id, req.user);
  if (typeof submission.populate === 'function') {
    await submission.populate('userId', 'departmentUnitName designatedCategory inChargeName officialEmail');
  }
  const validationSummary = buildSubmissionValidationSummary(
    submission,
    Boolean(submission.verificationConfirmed),
  );
  return sendSuccess(res, {
    message: 'Submission details retrieved',
    data: { submission, validationSummary },
  });
});

export const reviewSubmissionDecision = asyncHandler(async (req, res) => {
  const result = await reviewSubmission({
    submissionId: req.params.id,
    adminId: req.user._id,
    newStatus: req.body.newStatus,
    remarks: req.body.remarks,
  });

  return sendSuccess(res, {
    message: `Submission transitioned to ${result.submission.submissionStatus}`,
    data: result,
  });
});

export const getReviewLogs = asyncHandler(async (req, res) => {
  const logs = await getSubmissionReviewLogs(req.params.id);
  return sendSuccess(res, {
    message: 'Review audit history retrieved',
    data: { logs },
  });
});

export const getSubmissionHistory = asyncHandler(async (req, res) => {
  const versions = await getSubmissionVersions(req.params.id);
  return sendSuccess(res, {
    message: 'Submission version history retrieved',
    data: { versions },
  });
});

export const getUsers = asyncHandler(async (req, res) => {
  const result = await listUsers(req.query);
  return sendSuccess(res, {
    message: 'Registered accounts retrieved',
    data: result,
  });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await updateUserAccountStatus(
    req.params.id,
    req.body.accountStatus,
    req.user._id,
  );
  return sendSuccess(res, {
    message: 'User account status updated',
    data: { user },
  });
});
