import {
  SUBMISSION_STATUSES,
  TRANSITION_ROLE_MAP,
  VALID_STATUS_TRANSITIONS,
} from '../constants/submissionStatus.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Checks whether a status transition is allowed for the given actor role.
 */
export function canTransitionStatus(currentStatus, targetStatus, actorRole) {
  const allowedTargets = VALID_STATUS_TRANSITIONS[currentStatus] || [];
  if (!allowedTargets.includes(targetStatus)) {
    return false;
  }

  const allowedRoles = TRANSITION_ROLE_MAP[targetStatus] || [];
  return allowedRoles.includes(actorRole);
}

/**
 * Throws an ApiError if the requested submission status transition is invalid or unauthorized.
 */
export function assertValidStatusTransition(currentStatus, targetStatus, actorRole) {
  const allowedTargets = VALID_STATUS_TRANSITIONS[currentStatus] || [];
  if (!allowedTargets.includes(targetStatus)) {
    throw new ApiError(
      400,
      `Invalid status transition from ${currentStatus} to ${targetStatus}`,
    );
  }

  const allowedRoles = TRANSITION_ROLE_MAP[targetStatus] || [];
  if (!allowedRoles.includes(actorRole)) {
    throw new ApiError(
      403,
      `Role ${actorRole} is not permitted to transition submission to ${targetStatus}`,
    );
  }
}

export function isEditableStatus(status) {
  return (
    status === SUBMISSION_STATUSES.DRAFT ||
    status === SUBMISSION_STATUSES.CHANGES_REQUESTED ||
    status === SUBMISSION_STATUSES.CHANGES_REQUESTED_FROM_USER
  );
}
