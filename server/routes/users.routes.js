import { Router } from 'express';
import {
  getNotifications,
  getProfile,
  markAllNotificationsRead,
  markNotificationRead,
  updateProfile,
} from '../controllers/users.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { idParamSchema } from '../validators/common.validator.js';
import { updateProfileSchema } from '../validators/user.validator.js';

const router = Router();

router.use(authenticate);
router.get('/profile', getProfile);
router.patch('/profile', validateRequest({ body: updateProfileSchema }), updateProfile);
router.get('/notifications', getNotifications);
router.patch('/notifications/read-all', markAllNotificationsRead);
router.patch(
  '/notifications/:id/read',
  validateRequest({ params: idParamSchema('id') }),
  markNotificationRead,
);

export default router;
