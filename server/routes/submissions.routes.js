import { Router } from 'express';
import {
  create,
  getById,
  getLogs,
  getMyStats,
  listMine,
  remove,
  submit,
  update,
} from '../controllers/submissions.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { ROLES } from '../constants/submissionStatus.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  createSubmissionSchema,
  submitFinalSubmissionSchema,
  updateSubmissionSchema,
} from '../validators/submission.validator.js';

const router = Router();

router.use(authenticate);

router.post('/', authorize(ROLES.USER), validateRequest({ body: createSubmissionSchema }), create);
router.get('/stats', authorize(ROLES.USER), getMyStats);
router.get('/', authorize(ROLES.USER), listMine);
router.get('/:id', validateRequest({ params: idParamSchema('id') }), getById);
router.get('/:id/logs', validateRequest({ params: idParamSchema('id') }), getLogs);
router.patch(
  '/:id',
  authorize(ROLES.USER),
  validateRequest({ params: idParamSchema('id'), body: updateSubmissionSchema }),
  update,
);
router.post(
  '/:id/submit',
  authorize(ROLES.USER),
  validateRequest({ params: idParamSchema('id'), body: submitFinalSubmissionSchema }),
  submit,
);
router.delete(
  '/:id',
  authorize(ROLES.USER),
  validateRequest({ params: idParamSchema('id') }),
  remove,
);

export default router;
