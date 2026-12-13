import { Router } from 'express';
import {
  getDashboardStats,
  getReviewLogs,
  getSubmissionById,
  getSubmissionHistory,
  getUsers,
  listSubmissions,
  reviewSubmissionDecision,
  updateUserStatus,
} from '../controllers/admin.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { ROLES } from '../constants/submissionStatus.js';
import { idParamSchema } from '../validators/common.validator.js';
import { reviewSubmissionSchema } from '../validators/submission.validator.js';
import { adminUpdateUserStatusSchema } from '../validators/user.validator.js';

const router = Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/stats', getDashboardStats);
router.get('/submissions', listSubmissions);
router.get('/submissions/:id', validateRequest({ params: idParamSchema('id') }), getSubmissionById);
router.patch(
  '/submissions/:id/review',
  validateRequest({ params: idParamSchema('id'), body: reviewSubmissionSchema }),
  reviewSubmissionDecision,
);
router.get('/submissions/:id/logs', validateRequest({ params: idParamSchema('id') }), getReviewLogs);
router.get(
  '/submissions/:id/versions',
  validateRequest({ params: idParamSchema('id') }),
  getSubmissionHistory,
);

router.get('/users', getUsers);
router.patch(
  '/users/:id/status',
  validateRequest({ params: idParamSchema('id'), body: adminUpdateUserStatusSchema }),
  updateUserStatus,
);

export default router;
