import { Router } from 'express';
import {
  analytics,
  byCategory,
  exportCsv,
  exportExcel,
  exportPdf,
  newsletterSummary,
  summary,
} from '../controllers/reports.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { ROLES } from '../constants/submissionStatus.js';

const router = Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/summary', summary);
router.get('/by-category', byCategory);
router.get('/analytics', analytics);
router.get('/newsletter-summary', newsletterSummary);
router.get('/export/csv', exportCsv);
router.get('/export/excel', exportExcel);
router.get('/export/pdf', exportPdf);

export default router;
