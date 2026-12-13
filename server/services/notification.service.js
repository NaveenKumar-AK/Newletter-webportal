import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSubmissionStatusEmail } from './email.service.js';

const STATUS_NOTIFICATION_TEMPLATES = {
  SECTOR_SUBMISSION_RECEIVED: {
    title: 'New Submission Awaiting Sector Verification',
    buildMessage: (dept) =>
      `A new Annual Newsletter 2026 submission for ${dept} is waiting for your verification.`,
  },
  ADMIN_SUBMISSION_RECEIVED: {
    title: 'Submission Awaiting Admin Approval',
    buildMessage: (dept) =>
      `The sector administrator has verified the Annual Newsletter 2026 submission for ${dept}.`,
  },
  SECTOR_CHANGES_REQUESTED: {
    title: 'Changes Requested by Sector Administrator',
    buildMessage: (dept, remarks) =>
      `Corrections were requested on your submission for ${dept}.${remarks ? ` Remarks: ${remarks}` : ''}`,
  },
  ADMIN_CHANGES_REQUESTED: {
    title: 'Admin Requested Changes',
    buildMessage: (dept, remarks) =>
      `The Admin requested changes to the submission for ${dept}.${remarks ? ` Remarks: ${remarks}` : ''}`,
  },
  SECTOR_VERIFIED: {
    title: 'Submission Forwarded to Admin',
    buildMessage: (dept) =>
      `Your submission for ${dept} was verified by the sector administrator and forwarded to Admin.`,
  },
  SUBMISSION_RECEIVED: {
    title: 'Submission Received',
    buildMessage: (dept) =>
      `Your Annual Newsletter 2026 submission for ${dept} has been received and queued for sector verification.`,
  },
  UNDER_REVIEW: {
    title: 'Submission Under Review',
    buildMessage: (dept) =>
      `An editorial administrator has started reviewing the submission for ${dept}.`,
  },
  APPROVED: {
    title: 'Submission Approved',
    buildMessage: (dept) =>
      `Congratulations! Your Annual Newsletter 2026 submission for ${dept} has been approved for publication.`,
  },
  REJECTED: {
    title: 'Submission Rejected',
    buildMessage: (dept, remarks) =>
      `Your submission for ${dept} was rejected during editorial review.${remarks ? ` Remarks: ${remarks}` : ''}`,
  },
  CHANGES_REQUESTED: {
    title: 'Changes Requested',
    buildMessage: (dept, remarks) =>
      `Corrections were requested on your submission for ${dept}. Please edit and resubmit.${remarks ? ` Remarks: ${remarks}` : ''}`,
  },
};

/**
 * Records a persistent dashboard notification and triggers transactional email if configured.
 */
export async function createSubmissionStatusNotification({
  submission,
  statusType,
  remarks = '',
  recipientId,
}) {
  const template = STATUS_NOTIFICATION_TEMPLATES[statusType];
  if (!template || !submission) return null;

  const owner = await User.findById(submission.userId).select(
    'inChargeName officialEmail departmentUnitName',
  );
  const recipient = recipientId
    ? await User.findById(recipientId).select('inChargeName officialEmail departmentUnitName')
    : owner;
  if (recipientId && !recipient) {
    throw new ApiError(404, 'Notification recipient not found');
  }
  const deptName = submission.departmentUnit || owner?.departmentUnitName || 'your department';

  const notification = await Notification.create({
    userId: recipient?._id || submission.userId,
    submissionId: submission._id,
    type: statusType,
    title: template.title,
    message: template.buildMessage(deptName, remarks),
    remarks: remarks || '',
  });

  if (recipient?.officialEmail) {
    try {
      await sendSubmissionStatusEmail({
        to: recipient.officialEmail,
        name: recipient.inChargeName,
        departmentUnit: deptName,
        statusType,
        submissionId: submission._id,
        remarks,
      });
    } catch (err) {
      console.warn('Transactional status email delivery failed:', err?.message || err);
    }
  }

  return notification;
}

export async function listUserNotifications(userId, { limit = 20 } = {}) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ userId })
      .sort({ createdAt: -1 })
      .limit(safeLimit),
    Notification.countDocuments({ userId, isRead: false }),
  ]);

  return { notifications, unreadCount };
}

export async function markNotificationAsRead(notificationId, userId) {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true },
  );

  if (!notification) {
    throw new ApiError(404, 'Notification not found');
  }

  return notification;
}

export async function markAllUserNotificationsAsRead(userId) {
  const result = await Notification.updateMany(
    { userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } },
  );
  return { modifiedCount: result.modifiedCount || 0 };
}
