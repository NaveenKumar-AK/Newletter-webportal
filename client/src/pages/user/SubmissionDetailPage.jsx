import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, History, Pencil } from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton.jsx';
import { SubmissionProgressCard } from '../../components/submissions/SubmissionProgressCard.jsx';
import { resolveApiFileUrl } from '../../services/api.js';
import {
  fetchSubmissionById,
  fetchSubmissionLogs,
} from '../../services/submission.service.js';

function formatDisplayDate(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN');
}

function NestedAttachmentPreview({ item }) {
  const photos = item.photographs || [];
  const docs = item.documents || [];
  const charts = item.charts || [];

  if (photos.length === 0 && docs.length === 0 && charts.length === 0) return null;

  return (
    <div className="mt-3 space-y-2 border-t border-slate-200 pt-2.5 text-xs">
      {photos.length > 0 && (
        <div>
          <p className="font-semibold text-tce-primary">Photographs ({photos.length})</p>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
            {photos.map((ph, idx) => (
              <div key={ph._id || idx} className="rounded border border-slate-200 bg-white p-2">
                {ph.originalFileUrl && (
                  <img
                    src={resolveApiFileUrl(ph.originalFileUrl)}
                    alt={ph.title}
                    className="h-28 w-full rounded object-cover"
                  />
                )}
                <p className="mt-1 font-medium text-tce-text">{ph.title}</p>
                {ph.caption && <p className="mt-0.5 text-slate-600">{ph.caption}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {docs.length > 0 && (
        <div>
          <p className="font-semibold text-tce-primary">Related Documents ({docs.length})</p>
          <ul className="mt-1 space-y-1">
            {docs.map((doc, idx) => (
              <li key={doc._id || idx}>
                <a
                  href={resolveApiFileUrl(doc.fileUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-tce-secondary underline"
                >
                  {doc.title && doc.title !== doc.originalFileName
                    ? `${doc.title} (${doc.originalFileName})`
                    : doc.originalFileName}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {charts.length > 0 && (
        <div>
          <p className="font-semibold text-tce-primary">Charts & Graphs ({charts.length})</p>
          <ul className="mt-1 space-y-1 text-slate-600">
            {charts.map((c, idx) => (
              <li key={c._id || idx}>
                • [{c.chartType || 'Bar Chart'}] {c.chartTitle || c.chartCategory || 'Chart'}
                {c.reportingPeriod ? ` (${c.reportingPeriod})` : ''}
                {c.oneLineTakeaway ? ` — ${c.oneLineTakeaway}` : ''}
                {c.excelFile?.fileUrl && (
                  <>
                    {' '}
                    <a
                      href={resolveApiFileUrl(c.excelFile.fileUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-tce-secondary underline"
                    >
                      [{c.excelFile.originalFileName}]
                    </a>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function SubmissionDetailPage() {
  const { id } = useParams();
  const [submission, setSubmission] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadLogs() {
      if (!id || typeof fetchSubmissionLogs !== 'function') return;
      try {
        const res = await fetchSubmissionLogs(id);
        if (active) {
          setLogs(res?.data?.logs || []);
        }
      } catch {
        // Non-blocking: logs may be unavailable in older mocked environments
      }
    }
    loadLogs();
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await fetchSubmissionById(id);
        if (active) setSubmission(res?.data?.submission || null);
      } catch (err) {
        if (active) setError(err.normalizedMessage || 'Unable to load submission details.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) return <LoadingSkeleton variant="card" />;

  if (error) {
    return (
      <div className="space-y-4">
        <AlertBanner variant="error" title="Access Denied or Not Found">
          {error}
        </AlertBanner>
        <Link
          to="/user/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-tce-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Return to Dashboard</span>
        </Link>
      </div>
    );
  }

  if (!submission) return null;

  const isEditable =
    submission.submissionStatus === 'DRAFT' ||
    submission.submissionStatus === 'CHANGES_REQUESTED' ||
    submission.submissionStatus === 'CHANGES_REQUESTED_FROM_USER';

  const totalPhotographs =
    (submission.photographs?.length || 0) +
    (submission.events || []).reduce((s, e) => s + (e.photographs?.length || 0), 0) +
    (submission.achievements || []).reduce((s, a) => s + (a.photographs?.length || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/user/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-tce-primary hover:text-tce-secondary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Dashboard</span>
        </Link>

        {isEditable && (
          <Link
            to={`/user/submissions/${submission._id}/edit`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-tce-primary px-3.5 py-2 text-sm font-medium text-white hover:bg-[#1b3e69]"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span>{submission.submissionStatus === 'DRAFT' ? 'Continue Draft' : 'Edit Submission'}</span>
          </Link>
        )}
      </div>

      <SubmissionProgressCard submission={submission} />

      {['CHANGES_REQUESTED', 'CHANGES_REQUESTED_FROM_USER'].includes(submission.submissionStatus) && (
        <AlertBanner
          variant="warning"
          title={submission.submissionStatus === 'CHANGES_REQUESTED_FROM_USER' ? 'Changes Requested by Sector Administrator' : 'Changes Requested by Administrator'}
        >
          <div className="space-y-3" data-testid="changes-requested-remarks">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="font-medium">
                {submission.adminRemarks ||
                  'Administrator requested corrections before final approval. Please update and re-submit.'}
              </p>
            </div>
            <div>
              <Link
                to={`/user/submissions/${submission._id}/edit`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Update & Resubmit</span>
              </Link>
            </div>
          </div>
        </AlertBanner>
      )}

      {!['CHANGES_REQUESTED', 'CHANGES_REQUESTED_FROM_USER'].includes(submission.submissionStatus) && submission.adminRemarks && (
        <AlertBanner
          variant={['REJECTED', 'REJECTED_BY_ADMIN', 'REJECTED_BY_SECTOR_ADMIN'].includes(submission.submissionStatus) ? 'error' : 'info'}
          title={
            ['REJECTED', 'REJECTED_BY_ADMIN', 'REJECTED_BY_SECTOR_ADMIN'].includes(submission.submissionStatus)
              ? 'Submission Rejected — Administrator Remarks'
              : 'Administrator Remarks'
          }
        >
          {submission.adminRemarks}
        </AlertBanner>
      )}

      {logs.length > 0 && (
        <Card
          title="Editorial Review History"
          subtitle="Chronological record of submission reviews and status updates."
        >
          <ol className="space-y-3" data-testid="review-history-card">
            {logs.map((entry) => (
              <li
                key={entry._id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <History className="h-4 w-4 text-tce-primary" aria-hidden="true" />
                    <StatusBadge status={entry.previousStatus} />
                    <span className="text-xs text-slate-500">→</span>
                    <StatusBadge status={entry.newStatus} />
                  </div>
                  <span className="text-xs text-slate-500">
                    {entry.createdAt
                      ? new Date(entry.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : ''}
                  </span>
                </div>
                {entry.remarks && (
                  <p className="mt-2 text-sm text-tce-text">{entry.remarks}</p>
                )}
                {entry.adminId?.inChargeName && (
                  <p className="mt-1 text-xs text-slate-500">
                    Reviewed by {entry.adminId.inChargeName}
                    {entry.adminId.designation ? ` (${entry.adminId.designation})` : ''}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </Card>
      )}

      <Card
        title="Year Highlights - JAN 2026 - DEC 2026"
        subtitle="Departmental overview for the annual edition."
      >
        <p className="mb-3 text-lg font-semibold text-tce-primary">
          {submission.title || submission.departmentUnit}
        </p>
        {submission.description && (
          <p className="mb-4 whitespace-pre-line text-sm text-slate-600">{submission.description}</p>
        )}
        <p className="whitespace-pre-line text-sm leading-relaxed text-tce-text">
          {submission.yearAtAGlance || 'No Year Highlights - JAN 2026 - DEC 2026 narrative saved yet.'}
        </p>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card title="Events">
          <p className="text-2xl font-bold text-tce-primary">{submission.events?.length || 0}</p>
        </Card>
        <Card title="Achievements">
          <p className="text-2xl font-bold text-tce-secondary">
            {submission.achievements?.length || 0}
          </p>
        </Card>
        <Card title="Photographs">
          <p className="text-2xl font-bold text-tce-primary">{totalPhotographs}</p>
        </Card>
      </div>

      {submission.events?.length > 0 && (
        <Card
          title="Events and Related Content"
          subtitle={`${submission.events.length} recorded event(s)`}
        >
          <ul className="space-y-4">
            {submission.events.map((ev, index) => (
              <li
                key={ev._id || index}
                className="rounded-lg border border-slate-200 bg-tce-background/60 p-4 text-sm"
              >
                <p className="font-semibold text-tce-primary">
                  {index + 1}. {ev.title}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  {formatDisplayDate(ev.date)} • {ev.venue} • {ev.organisingInstitution} •{' '}
                  {ev.participantsBeneficiaries}
                </p>
                <p className="mt-2 text-xs text-tce-text">{ev.outcome}</p>
                <NestedAttachmentPreview item={ev} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {submission.achievements?.length > 0 && (
        <Card
          title="Achievements and Related Content"
          subtitle={`${submission.achievements.length} recorded achievement(s)`}
        >
          <ul className="space-y-4">
            {submission.achievements.map((ach, index) => {
              const period = ach.reportingPeriod || formatDisplayDate(ach.date);
              const metaParts = [
                period,
                ach.achievementCategory,
                ach.organisedBy,
                ach.awardingInstitution,
                ach.rankPosition || ach.rankPrize,
                ach.place,
                ach.keyPersons || ach.recipientName,
              ].filter(Boolean);

              return (
                <li
                  key={ach._id || index}
                  className="rounded-lg border border-slate-200 bg-tce-background/60 p-4 text-sm"
                >
                  <p className="font-semibold text-tce-primary">
                    {index + 1}. {ach.achievementTitle}
                  </p>
                  {metaParts.length > 0 && (
                    <p className="mt-1 text-xs text-slate-600">{metaParts.join(' • ')}</p>
                  )}
                  <p className="mt-2 text-xs text-tce-text">{ach.description}</p>
                  <NestedAttachmentPreview item={ach} />
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* Legacy Top-Level Attachments (shown only for older pre-restructure submissions) */}
      {(submission.photographs?.length > 0 ||
        submission.wordDocument ||
        submission.statisticalTables?.length > 0 ||
        submission.chartEntries?.length > 0) && (
        <Card title="Legacy Supporting Attachments">
          <div className="space-y-4 text-sm">
            {submission.photographs?.length > 0 && (
              <div>
                <p className="font-semibold text-tce-primary">
                  Photographs ({submission.photographs.length})
                </p>
                <ul className="mt-1 space-y-1 text-xs text-slate-600">
                  {submission.photographs.map((photo, index) => (
                    <li key={photo._id || index}>
                      • {photo.title} ({photo.width} × {photo.height} px) — {photo.caption}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {submission.wordDocument && (
              <div>
                <p className="font-semibold text-tce-primary">Word Document (.docx)</p>
                <a
                  href={resolveApiFileUrl(submission.wordDocument.fileUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-tce-secondary underline"
                >
                  {submission.wordDocument.originalFileName}
                </a>
              </div>
            )}

            {submission.statisticalTables?.length > 0 && (
              <div>
                <p className="font-semibold text-tce-primary">
                  Statistical Entries ({submission.statisticalTables.length})
                </p>
                <ul className="mt-1 space-y-1 text-xs text-slate-600">
                  {submission.statisticalTables.map((row, i) => (
                    <li key={row._id || i}>
                      • {row.tableTitle} — {row.indicator}: <strong>{row.value}</strong> {row.unit} (
                      {row.reportingPeriod}, Source: {row.verifiedSource})
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {submission.chartEntries?.length > 0 && (
              <div>
                <p className="font-semibold text-tce-primary">
                  Chart Data Entries ({submission.chartEntries.length})
                </p>
                <ul className="mt-1 space-y-1 text-xs text-slate-600">
                  {submission.chartEntries.map((c, i) => (
                    <li key={c._id || i}>
                      • [{c.chartType}] {c.chartTitle} — {c.oneLineTakeaway}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
