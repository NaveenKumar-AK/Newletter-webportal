import { Router } from 'express';
import { z } from 'zod';
import {
  createChart,
  createStatisticalRow,
  deleteChart,
  deleteStatisticalRow,
  deleteStatsFile,
  deleteWordDoc,
  downloadDocumentMeta,
  getSubmissionDocuments,
  saveSupportingData,
  streamDocumentFile,
  updateSupportingOption,
  uploadStatsFile,
  uploadWordDoc,
} from '../controllers/documents.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { uploadDocumentMiddleware } from '../middleware/upload.middleware.js';
import { ROLES } from '../constants/submissionStatus.js';
import { objectIdSchema } from '../validators/common.validator.js';
import {
  supportingDataInputSchema,
  supportingDataOptionSchema,
} from '../validators/submission.validator.js';
import { MAX_DOCX_BYTES, MAX_EXCEL_BYTES } from '../services/documentValidation.service.js';

const router = Router();
const submissionParamSchema = z.object({ submissionId: objectIdSchema });
const rowParamSchema = z.object({ submissionId: objectIdSchema, rowId: objectIdSchema });
const chartParamSchema = z.object({ submissionId: objectIdSchema, chartId: objectIdSchema });
const downloadParamSchema = z.object({
  submissionId: objectIdSchema,
  assetType: z.enum(['word', 'statistical', 'chart', 'photograph', 'document']),
});
const fileParamSchema = z.object({ fileId: objectIdSchema });

router.use(authenticate);

router.get(
  '/file/:fileId',
  authorize(ROLES.USER, ROLES.SECTOR_ADMIN, ROLES.ADMIN),
  validateRequest({ params: fileParamSchema }),
  streamDocumentFile,
);

router.get(
  '/:submissionId',
  validateRequest({ params: submissionParamSchema }),
  getSubmissionDocuments,
);

router.get(
  '/:submissionId/download/:assetType',
  validateRequest({ params: downloadParamSchema }),
  downloadDocumentMeta,
);

router.post(
  '/:submissionId/word',
  authorize(ROLES.USER),
  validateRequest({ params: submissionParamSchema }),
  uploadDocumentMiddleware(MAX_DOCX_BYTES, 'file'),
  uploadWordDoc,
);

router.delete(
  '/:submissionId/word',
  authorize(ROLES.USER),
  validateRequest({ params: submissionParamSchema }),
  deleteWordDoc,
);

router.put(
  '/:submissionId/supporting-option',
  authorize(ROLES.USER),
  validateRequest({ params: submissionParamSchema, body: supportingDataOptionSchema }),
  updateSupportingOption,
);

router.post(
  '/:submissionId/statistical-rows',
  authorize(ROLES.USER),
  validateRequest({ params: submissionParamSchema }),
  createStatisticalRow,
);

router.delete(
  '/:submissionId/statistical-rows/:rowId',
  authorize(ROLES.USER),
  validateRequest({ params: rowParamSchema }),
  deleteStatisticalRow,
);

router.post(
  '/:submissionId/statistical-file',
  authorize(ROLES.USER),
  validateRequest({ params: submissionParamSchema }),
  uploadDocumentMiddleware(MAX_EXCEL_BYTES, 'file'),
  uploadStatsFile,
);

router.delete(
  '/:submissionId/statistical-file',
  authorize(ROLES.USER),
  validateRequest({ params: submissionParamSchema }),
  deleteStatsFile,
);

router.post(
  '/:submissionId/charts',
  authorize(ROLES.USER),
  validateRequest({ params: submissionParamSchema }),
  uploadDocumentMiddleware(MAX_EXCEL_BYTES, 'file'),
  createChart,
);

router.delete(
  '/:submissionId/charts/:chartId',
  authorize(ROLES.USER),
  validateRequest({ params: chartParamSchema }),
  deleteChart,
);

router.put(
  '/:submissionId/supporting-data',
  authorize(ROLES.USER),
  validateRequest({ params: submissionParamSchema, body: supportingDataInputSchema }),
  saveSupportingData,
);

export default router;
