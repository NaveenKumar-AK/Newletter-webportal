import { Router } from 'express';
import { getDesignatedCategories, getHealthStatus } from '../controllers/health.controller.js';

const router = Router();

router.get('/', getHealthStatus);
router.get('/categories', getDesignatedCategories);

export default router;
