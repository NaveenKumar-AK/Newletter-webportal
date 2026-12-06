import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Eye,
  FileText,
  Hash,
} from 'lucide-react';
import { Card } from '../common/Card.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';

function formatSubmissionDate(value) {
  if (!value) return 'Just now';
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SubmissionSuccessScreen({ submission }) {
  if (!submission) return null;

  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="submission-success-screen">
      <Card>
        <div className="flex flex-col items-center px-2 py-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
          </div>

          <h1 className="mt-5 text-2xl font-bold text-tce-primary">
            Submission Confirmed
          </h1>

          <p className="mt-2 max-w-xl text-base font-medium text-tce-text">
            Your Annual Newsletter 2026 submission has been successfully submitted.
          </p>

          <p className="mt-2 max-w-lg text-sm text-slate-600">
            Your department content is now locked for editorial review. You will see any
            administrator feedback or change requests on your dashboard.
          </p>

          <dl className="mt-6 grid w-full max-w-xl gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left sm:grid-cols-2">
            <div className="rounded-lg bg-white p-3 shadow-xs">
              <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                <Hash className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Submission ID</span>
              </dt>
              <dd className="mt-1 font-mono text-xs font-semibold text-tce-primary break-all">
                {submission._id}
              </dd>
            </div>

            <div className="rounded-lg bg-white p-3 shadow-xs">
              <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Department / Unit</span>
              </dt>
              <dd className="mt-1 text-sm font-semibold text-tce-text">
                {submission.departmentUnit}
              </dd>
            </div>

            <div className="rounded-lg bg-white p-3 shadow-xs">
              <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Submission Date</span>
              </dt>
              <dd className="mt-1 text-sm font-medium text-tce-text">
                {formatSubmissionDate(submission.submittedAt)}
              </dd>
            </div>

            <div className="rounded-lg bg-white p-3 shadow-xs">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Current Status
              </dt>
              <dd className="mt-1.5">
                <StatusBadge status={submission.submissionStatus} />
              </dd>
            </div>
          </dl>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={`/user/submissions/${submission._id}`}
              className="inline-flex items-center gap-2 rounded-lg bg-tce-primary px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#1b3e69]"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>View Submission</span>
            </Link>

            <Link
              to="/user/dashboard"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-tce-text transition-colors hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Return to Dashboard</span>
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}
