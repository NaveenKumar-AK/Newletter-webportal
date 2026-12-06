import { updateUserProfile } from '../services/user.service.js';
import {
  listUserNotifications,
  markAllUserNotificationsAsRead,
  markNotificationAsRead,
} from '../services/notification.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const getProfile = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    message: 'User profile retrieved',
    data: { user: req.user },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await updateUserProfile(req.user._id, req.body);

  return sendSuccess(res, {
    message: 'User profile updated',
    data: { user },
  });
});

export const getNotifications = asyncHandler(async (req, res) => {
  const result = await listUserNotifications(req.user._id, req.query);
  return sendSuccess(res, {
    message: 'User notifications retrieved',
    data: result,
  });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await markNotificationAsRead(req.params.id, req.user._id);
  return sendSuccess(res, {
    message: 'Notification marked as read',
    data: { notification },
  });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const result = await markAllUserNotificationsAsRead(req.user._id);
  return sendSuccess(res, {
    message: 'All notifications marked as read',
    data: result,
  });
});
