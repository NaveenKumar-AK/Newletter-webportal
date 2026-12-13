import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { uploadPhotosMiddleware } from '../middleware/upload.middleware.js';
import { ROLES } from '../constants/submissionStatus.js';
import { objectIdSchema } from '../validators/common.validator.js';
import {
  photographInputSchema,
  photographUpdateSchema,
} from '../validators/submission.validator.js';
import { createSubItemController } from '../controllers/subItem.controller.js';
import {
  deletePhotographEntry,
  inspectPhotograph,
  streamPhotographFile,
  updateUploadedPhotograph,
  uploadPhotographEntry,
} from '../controllers/photographs.controller.js';

const router = Router();
const submissionParamSchema = z.object({ submissionId: objectIdSchema });
const itemParamsSchema = z.object({
  submissionId: objectIdSchema,
  itemId: objectIdSchema,
});
const fileParamSchema = z.object({ fileId: objectIdSchema });
const metadataController = createSubItemController('photographs', 'Photograph');

router.use(authenticate);

// Stream original photograph stored in MongoDB GridFS (accessible to owning USER and ADMIN)
router.get(
  '/file/:fileId',
  authorize(ROLES.USER, ROLES.SECTOR_ADMIN, ROLES.ADMIN),
  validateRequest({ params: fileParamSchema }),
  streamPhotographFile,
);

router.use(authorize(ROLES.USER));

// Pre-upload Sharp quality inspection (no storage write)
router.post('/inspect', uploadPhotosMiddleware(1, 'photo'), inspectPhotograph);

// Multipart upload + Sharp validation + MongoDB GridFS storage
router.post(
  '/:submissionId/upload',
  validateRequest({ params: submissionParamSchema }),
  uploadPhotosMiddleware(2, 'photos'),
  uploadPhotographEntry,
);

router.patch(
  '/:submissionId/:itemId/upload',
  validateRequest({ params: itemParamsSchema }),
  uploadPhotosMiddleware(2, 'photos'),
  updateUploadedPhotograph,
);

// Metadata-only fallback routes (preserved for Module 02 API compatibility)
router.post(
  '/:submissionId',
  validateRequest({ params: submissionParamSchema, body: photographInputSchema }),
  metadataController.add,
);

router.patch(
  '/:submissionId/:itemId',
  validateRequest({ params: itemParamsSchema, body: photographUpdateSchema }),
  metadataController.update,
);

// Delete entry + clean up stored MongoDB assets
router.delete(
  '/:submissionId/:itemId',
  validateRequest({ params: itemParamsSchema }),
  deletePhotographEntry,
);

export default router;
