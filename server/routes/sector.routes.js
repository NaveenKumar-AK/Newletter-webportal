import { Router } from 'express';
import {
  getDashboard,
  getSubmission,
  getVersions,
  listSubmissions,
  reviewSubmission,
  updateSubmission,
} from '../controllers/sector.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { ROLES } from '../constants/submissionStatus.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { idParamSchema } from '../validators/common.validator.js';
import { sectorReviewSchema, sectorSubmissionUpdateSchema } from '../validators/sector.validator.js';

const router = Router();
router.use(authenticate, authorize(ROLES.SECTOR_ADMIN));
router.get('/stats', getDashboard);
router.get('/submissions', listSubmissions);
router.get('/submissions/:id', validateRequest({ params: idParamSchema('id') }), getSubmission);
router.get(
  '/submissions/:id/versions',
  validateRequest({ params: idParamSchema('id') }),
  getVersions,
);
router.patch(
  '/submissions/:id',
  validateRequest({
    params: idParamSchema('id'),
    body: sectorSubmissionUpdateSchema,
  }),
  updateSubmission,
);
router.post(
  '/submissions/:id/review',
  validateRequest({ params: idParamSchema('id'), body: sectorReviewSchema }),
  reviewSubmission,
);

export default router;
