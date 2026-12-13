import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import {
  uploadDocumentMiddleware,
  uploadPhotosMiddleware,
} from '../middleware/upload.middleware.js';
import { ROLES } from '../constants/submissionStatus.js';
import { objectIdSchema } from '../validators/common.validator.js';
import { createSubItemController } from '../controllers/subItem.controller.js';
import { createNestedAttachmentController } from '../controllers/nestedAttachment.controller.js';
import { MAX_EXCEL_BYTES } from '../services/documentValidation.service.js';

const submissionParamSchema = z.object({ submissionId: objectIdSchema });
const itemParamsSchema = z.object({
  submissionId: objectIdSchema,
  itemId: objectIdSchema,
});
const photoParamsSchema = z.object({
  submissionId: objectIdSchema,
  itemId: objectIdSchema,
  photoId: objectIdSchema,
});
const docParamsSchema = z.object({
  submissionId: objectIdSchema,
  itemId: objectIdSchema,
  docId: objectIdSchema,
});
const chartParamsSchema = z.object({
  submissionId: objectIdSchema,
  itemId: objectIdSchema,
  chartId: objectIdSchema,
});

/**
 * Creates authenticated submission-owner and assigned sector-reviewer routes
 * for managing embedded submission items and their nested attachments.
 */
export function createSubItemRouter(
  fieldName,
  itemLabel,
  bodySchema,
  updateSchema = bodySchema.partial(),
) {
  const router = Router();
  const controller = createSubItemController(fieldName, itemLabel);
  const attachmentController = createNestedAttachmentController(fieldName);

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

  // Nested attachment routes scoped strictly to the parent Event or Achievement
  router.post(
    '/:submissionId/:itemId/photographs/upload',
    authorize(ROLES.USER),
    validateRequest({ params: itemParamsSchema }),
    uploadPhotosMiddleware(2, 'photos'),
    attachmentController.uploadPhoto,
  );

  router.patch(
    '/:submissionId/:itemId/photographs/:photoId/upload',
    authorize(ROLES.USER),
    validateRequest({ params: photoParamsSchema }),
    uploadPhotosMiddleware(2, 'photos'),
    attachmentController.updatePhoto,
  );

  router.delete(
    '/:submissionId/:itemId/photographs/:photoId',
    authorize(ROLES.USER),
    validateRequest({ params: photoParamsSchema }),
    attachmentController.deletePhoto,
  );

  router.post(
    '/:submissionId/:itemId/documents',
    authorize(ROLES.USER),
    validateRequest({ params: itemParamsSchema }),
    uploadDocumentMiddleware(MAX_EXCEL_BYTES, 'file'),
    attachmentController.uploadDocument,
  );

  router.delete(
    '/:submissionId/:itemId/documents/:docId',
    authorize(ROLES.USER),
    validateRequest({ params: docParamsSchema }),
    attachmentController.deleteDocument,
  );

  router.post(
    '/:submissionId/:itemId/charts',
    authorize(ROLES.USER),
    validateRequest({ params: itemParamsSchema }),
    uploadDocumentMiddleware(MAX_EXCEL_BYTES, 'file'),
    attachmentController.createChart,
  );

  router.delete(
    '/:submissionId/:itemId/charts/:chartId',
    authorize(ROLES.USER),
    validateRequest({ params: chartParamsSchema }),
    attachmentController.deleteChart,
  );

  return router;
}
