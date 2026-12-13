import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Eye, Pencil } from 'lucide-react';
import { ProgressIndicator } from '../ui/ProgressIndicator.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { AlertBanner } from '../common/AlertBanner.jsx';

const PROGRESS_STAGES = [
  'Draft',
  'Sector Verification',
  'Sector Review',
  'Admin Approval',
  'Approved',
  'Published',
];

const STATUS_TO_STEP_INDEX = {
  DRAFT: 0,
  PENDING_SECTOR_VERIFICATION: 1,
  CHANGES_REQUESTED_FROM_USER: 1,
  UNDER_SECTOR_REVIEW: 2,
  CHANGES_REQUESTED_BY_ADMIN: 2,
  PENDING_ADMIN_APPROVAL: 3,
  APPROVED: 4,
  PUBLISHED: 5,
  SUBMITTED: 1,
  UNDER_REVIEW: 2,
  CHANGES_REQUESTED: 3,
};

export function SubmissionProgressCard({ submission }) {
  const isRejected = ['REJECTED', 'REJECTED_BY_ADMIN', 'REJECTED_BY_SECTOR_ADMIN'].includes(
    submission.submissionStatus,
  );
  const currentStep = STATUS_TO_STEP_INDEX[submission.submissionStatus] ?? 0;
  const isEditable =
    submission.submissionStatus === 'DRAFT' ||
    ['CHANGES_REQUESTED', 'CHANGES_REQUESTED_FROM_USER'].includes(submission.submissionStatus);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-tce-primary">{submission.departmentUnit}</p>
            <StatusBadge status={submission.submissionStatus} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            ID: <span className="font-mono">{submission._id.slice(-8).toUpperCase()}</span> •{' '}
            {submission.designatedCategory} • Reporting Year {submission.reportingYear}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={`/user/submissions/${submission._id}`}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-tce-primary hover:bg-slate-50"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View</span>
          </Link>
          {isEditable && (
            <Link
              to={`/user/submissions/${submission._id}/edit`}
              className="inline-flex items-center gap-1 rounded-lg bg-tce-secondary px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#0c615b]"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {submission.submissionStatus === 'DRAFT' ? 'Continue Draft' : 'Edit'}
              </span>
            </Link>
          )}
        </div>
      </div>

      <div className="mt-4">
        {isRejected ? (
          <AlertBanner variant="error" title="Submission Rejected">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {submission.adminRemarks ||
                  'This submission was rejected during editorial review.'}
              </span>
            </span>
          </AlertBanner>
        ) : (
          <ProgressIndicator steps={PROGRESS_STAGES} currentStep={currentStep} />
        )}
      </div>
    </div>
  );
}
