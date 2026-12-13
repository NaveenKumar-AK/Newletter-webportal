import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import usersRoutes from './users.routes.js';
import submissionsRoutes from './submissions.routes.js';
import eventsRoutes from './events.routes.js';
import achievementsRoutes from './achievements.routes.js';
import photographsRoutes from './photographs.routes.js';
import documentsRoutes from './documents.routes.js';
import adminRoutes from './admin.routes.js';
import reportsRoutes from './reports.routes.js';
import sectorRoutes from './sector.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/submissions', submissionsRoutes);
router.use('/events', eventsRoutes);
router.use('/achievements', achievementsRoutes);
router.use('/photographs', photographsRoutes);
router.use('/documents', documentsRoutes);
router.use('/admin', adminRoutes);
router.use('/reports', reportsRoutes);
router.use('/sector', sectorRoutes);

export default router;
