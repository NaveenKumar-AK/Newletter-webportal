import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { ROLES } from '../constants/submissionStatus.js';
import { objectIdSchema } from '../validators/common.validator.js';
import { createSubItemController } from '../controllers/subItem.controller.js';

const submissionParamSchema = z.object({ submissionId: objectIdSchema });
const itemParamsSchema = z.object({
  submissionId: objectIdSchema,
  itemId: objectIdSchema,
});

/**
 * Creates authenticated submission-owner and assigned sector-reviewer routes
 * for managing embedded submission items.
 */
export function createSubItemRouter(
  fieldName,
  itemLabel,
  bodySchema,
  updateSchema = bodySchema.partial(),
) {
  const router = Router();
  const controller = createSubItemController(fieldName, itemLabel);

  router.use(authenticate, authorize(ROLES.USER, ROLES.SECTOR_ADMIN));

  router.post(
    '/:submissionId',
    validateRequest({ params: submissionParamSchema, body: bodySchema }),
    controller.add,
  );

  router.patch(
    '/:submissionId/:itemId',
    validateRequest({ params: itemParamsSchema, body: updateSchema }),
    controller.update,
  );

  router.delete(
    '/:submissionId/:itemId',
    validateRequest({ params: itemParamsSchema }),
    controller.remove,
  );

  return router;
}
