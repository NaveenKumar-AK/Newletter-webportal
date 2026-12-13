import {
  getSectorDashboardStats,
  getSectorSubmission,
  listSectorSubmissions,
  listSubmissionVersions,
  reviewSectorSubmission,
  updateSectorSubmission,
} from '../services/sectorReview.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const getDashboard = asyncHandler(async (req, res) =>
  sendSuccess(res, {
    message: 'Sector dashboard statistics retrieved',
    data: { stats: await getSectorDashboardStats(req.user) },
  }),
);

export const listSubmissions = asyncHandler(async (req, res) =>
  sendSuccess(res, {
    message: 'Assigned sector submissions retrieved',
    data: await listSectorSubmissions(req.user, req.query),
  }),
);

export const getSubmission = asyncHandler(async (req, res) =>
  sendSuccess(res, {
    message: 'Assigned sector submission retrieved',
    data: { submission: await getSectorSubmission(req.params.id, req.user) },
  }),
);

export const updateSubmission = asyncHandler(async (req, res) =>
  sendSuccess(res, {
    message: 'Sector review draft saved',
    data: { submission: await updateSectorSubmission(req.params.id, req.user, req.body) },
  }),
);

export const getVersions = asyncHandler(async (req, res) =>
  sendSuccess(res, {
    message: 'Submission version history retrieved',
    data: { versions: await listSubmissionVersions(req.params.id, req.user) },
  }),
);

export const reviewSubmission = asyncHandler(async (req, res) =>
  sendSuccess(res, {
    message: `Submission transitioned to ${req.body.action}`,
    data: await reviewSectorSubmission({
      submissionId: req.params.id,
      actor: req.user,
      action: req.body.action,
      remarks: req.body.remarks,
    }),
  }),
);
