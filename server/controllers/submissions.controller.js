import {
  createSubmission,
  deleteDraftSubmission,
  getSubmissionForActor,
  getSubmissionLogsForActor,
  getUserSubmissionStats,
  listUserSubmissions,
  submitSubmissionForReview,
  updateSubmission,
} from '../services/submission.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const create = asyncHandler(async (req, res) => {
  const submission = await createSubmission(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Submission draft created',
    data: { submission },
  });
});

export const listMine = asyncHandler(async (req, res) => {
  const { page, limit, status } = req.query;
  const { submissions, pagination } = await listUserSubmissions(req.user._id, {
    page,
    limit,
    status,
  });
  return sendSuccess(res, {
    message: 'User submissions retrieved',
    data: { submissions, pagination },
  });
});

export const getMyStats = asyncHandler(async (req, res) => {
  const stats = await getUserSubmissionStats(req.user._id);
  return sendSuccess(res, {
    message: 'User submission statistics retrieved',
    data: { stats },
  });
});

export const getById = asyncHandler(async (req, res) => {
  const submission = await getSubmissionForActor(req.params.id, req.user);
  return sendSuccess(res, {
    message: 'Submission retrieved',
    data: { submission },
  });
});

export const update = asyncHandler(async (req, res) => {
  const submission = await updateSubmission(req.params.id, req.user, req.body);
  return sendSuccess(res, {
    message: 'Submission updated',
    data: { submission },
  });
});

export const submit = asyncHandler(async (req, res) => {
  const idempotencyKey =
    req.get('Idempotency-Key') || req.body?.idempotencyKey || null;
  const submission = await submitSubmissionForReview(req.params.id, req.user, {
    verificationConfirmed: req.body?.verificationConfirmed,
    idempotencyKey,
  });
  return sendSuccess(res, {
    message: 'Your Annual Newsletter 2026 submission has been successfully submitted.',
    data: { submission },
  });
});

export const getLogs = asyncHandler(async (req, res) => {
  const logs = await getSubmissionLogsForActor(req.params.id, req.user);
  return sendSuccess(res, {
    message: 'Submission review history retrieved',
    data: { logs },
  });
});

export const remove = asyncHandler(async (req, res) => {
  const result = await deleteDraftSubmission(req.params.id, req.user);
  return sendSuccess(res, {
    message: 'Draft submission deleted',
    data: result,
  });
});
