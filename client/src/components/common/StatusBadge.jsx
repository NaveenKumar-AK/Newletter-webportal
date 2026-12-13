import React from 'react';

const VARIANT_CLASSES = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  info: 'bg-sky-50 text-tce-primary border-sky-200',
  success: 'bg-emerald-50 text-tce-secondary border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  error: 'bg-rose-50 text-rose-700 border-rose-200',
  accent: 'bg-[#D6A84F]/15 text-[#8B651E] border-[#D6A84F]/40',
};

const SUBMISSION_STATUS_MAP = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  PENDING_SECTOR_VERIFICATION: { variant: 'info', label: 'Pending Sector Verification' },
  UNDER_SECTOR_REVIEW: { variant: 'accent', label: 'Under Sector Review' },
  CHANGES_REQUESTED_FROM_USER: { variant: 'warning', label: 'Changes Requested from User' },
  REJECTED_BY_SECTOR_ADMIN: { variant: 'error', label: 'Rejected by Sector Administrator' },
  PENDING_ADMIN_APPROVAL: { variant: 'info', label: 'Pending Admin Approval' },
  CHANGES_REQUESTED_BY_ADMIN: { variant: 'warning', label: 'Changes Requested by Admin' },
  REJECTED_BY_ADMIN: { variant: 'error', label: 'Rejected by Admin' },
  PUBLISHED: { variant: 'success', label: 'Published' },
  SUBMITTED: { variant: 'info', label: 'Submitted' },
  UNDER_REVIEW: { variant: 'accent', label: 'Under Review' },
  CHANGES_REQUESTED: { variant: 'warning', label: 'Changes Requested' },
  APPROVED: { variant: 'success', label: 'Approved' },
  REJECTED: { variant: 'error', label: 'Rejected' },
};

export function StatusBadge({ variant = 'neutral', status, children, className = '' }) {
  const mapped = status ? SUBMISSION_STATUS_MAP[status] : null;
  const resolvedVariant = mapped?.variant || variant;
  const classes = VARIANT_CLASSES[resolvedVariant] || VARIANT_CLASSES.neutral;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${classes} ${className}`}
    >
      {children ?? mapped?.label ?? status}
    </span>
  );
}
