import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileEdit,
  FileSpreadsheet,
  FileText,
  History,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { FormTextarea } from '../../components/forms/FormTextarea.jsx';
import { PrimaryButton } from '../../components/ui/PrimaryButton.jsx';
import { SecondaryButton } from '../../components/ui/SecondaryButton.jsx';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog.jsx';
import { SubmissionProgressCard } from '../../components/submissions/SubmissionProgressCard.jsx';
import {
  VERIFICATION_STATEMENT,
  evaluateSubmissionSections,
} from '../../components/submissions/FinalValidationSummary.jsx';
import {
  fetchAdminAuthorizedDownload,
  fetchAdminSubmissionById,
  fetchAdminSubmissionLogs,
  fetchAdminSubmissionVersions,
  submitAdminReviewDecision,
} from '../../services/admin.service.js';
import {
  formatDisplayDate,
  formatDisplayDateTime,
  formatFileSize,
} from '../../utils/formatters.js';
import { countWords } from '../../utils/wordCount.js';
import { resolveApiFileUrl } from '../../services/api.js';
import { notify } from '../../utils/toast.js';

function triggerDownloadUrl(url, filename) {
  if (!url || typeof window === 'undefined') return;
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  if (filename) {
    link.download = filename;
  }
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function AdminSubmissionDetailPage() {
  const { id } = useParams();

  const [submission, setSubmission] = useState(null);
  const [validationSummary, setValidationSummary] = useState(null);
  const [logs, setLogs] = useState([]);
  const [versions, setVersions] = useState([]);
  const [versionsError, setVersionsError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingKey, setDownloadingKey] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState(null);
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);
  const [remarksModal, setRemarksModal] = useState(null); // { targetStatus, title, remarks, error }
  const [submittingDecision, setSubmittingDecision] = useState(false);

  const loadSubmissionDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [subRes, logsRes] = await Promise.all([
        fetchAdminSubmissionById(id),
        fetchAdminSubmissionLogs(id),
      ]);
      setSubmission(subRes?.data?.submission || null);
      setValidationSummary(subRes?.data?.validationSummary || null);
      setLogs(logsRes?.data?.logs || []);
      setVersionsError('');
      try {
        const versionsRes = await fetchAdminSubmissionVersions(id);
        setVersions(versionsRes?.data?.versions || []);
      } catch (versionError) {
        setVersions([]);
        setVersionsError(versionError.normalizedMessage || 'Content version history is temporarily unavailable.');
      }
    } catch (err) {
      setError(err.normalizedMessage || 'Unable to load submission details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadSubmissionDetail();
  }, [loadSubmissionDetail]);

  const handleAuthorizedDownload = async (
    assetType,
    { itemId, slot, parentType, parentId, key } = {},
  ) => {
    const busyKey =
      key || `${assetType}-${parentType || 'root'}-${parentId || ''}-${itemId || 'primary'}-${slot ?? 0}`;
    setDownloadingKey(busyKey);
    try {
      const res = await fetchAdminAuthorizedDownload(id, assetType, {
        itemId,
        slot,
        parentType,
        parentId,
      });
      const download = res?.data?.download;
      if (download?.fileUrl) {
        triggerDownloadUrl(resolveApiFileUrl(download.fileUrl), download.originalFileName);
      } else {
        notify.error('Download URL unavailable for this file.');
      }
    } catch (err) {
      notify.error(err.normalizedMessage || 'Authorized file access failed.');
    } finally {
      setDownloadingKey('');
    }
  };

  const executeReviewDecision = async ({ newStatus, remarks = '' }) => {
    setSubmittingDecision(true);
    try {
      const res = await submitAdminReviewDecision(id, { newStatus, remarks });
      if (res?.data?.submission) {
        setSubmission((prev) => ({ ...prev, ...res.data.submission }));
      }
      if (res?.data?.reviewLog) {
        setLogs((prev) => [res.data.reviewLog, ...prev]);
      } else {
        const logsRes = await fetchAdminSubmissionLogs(id);
        setLogs(logsRes?.data?.logs || []);
      }
      setApproveConfirmOpen(false);
      setRemarksModal(null);
      notify.success(`Submission marked as ${newStatus.replace(/_/g, ' ')}`);
    } catch (err) {
      const msg = err.normalizedMessage || 'Unable to save review decision.';
      if (remarksModal) {
        setRemarksModal((prev) => (prev ? { ...prev, error: msg } : null));
      } else {
        notify.error(msg);
      }
    } finally {
      setSubmittingDecision(false);
    }
  };

  const handleSubmitRemarksModal = async (event) => {
    event.preventDefault();
    if (!remarksModal) return;
    const trimmed = remarksModal.remarks.trim();
    if (!trimmed) {
      setRemarksModal((prev) => ({
        ...prev,
        error:
          ['REJECTED', 'REJECTED_BY_ADMIN'].includes(prev.targetStatus)
            ? 'Please provide rejection remarks before rejecting this submission.'
            : 'Please provide correction remarks describing the required updates.',
      }));
      return;
    }
    await executeReviewDecision({
      newStatus: remarksModal.targetStatus,
      remarks: trimmed,
    });
  };

  if (loading) {
    return <LoadingSkeleton variant="card" lines={6} />;
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Link
          to="/admin/submissions"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-tce-primary hover:text-tce-secondary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Submissions</span>
        </Link>
        <AlertBanner variant="error" title="Unable to Load Submission">
          {error}
        </AlertBanner>
      </div>
    );
  }

  if (!submission) return null;

  const yearWords = countWords(submission.yearAtAGlance || '');
  const isReviewable =
    submission.submissionStatus === 'PENDING_ADMIN_APPROVAL' ||
    submission.submissionStatus === 'SUBMITTED' ||
    submission.submissionStatus === 'UNDER_REVIEW';
  const isNewWorkflow = submission.submissionStatus === 'PENDING_ADMIN_APPROVAL';
  const rejectionStatus = isNewWorkflow ? 'REJECTED_BY_ADMIN' : 'REJECTED';
  const changesStatus = isNewWorkflow ? 'CHANGES_REQUESTED_BY_ADMIN' : 'CHANGES_REQUESTED';

  const fallbackEval = evaluateSubmissionSections({
    unitValues: {
      title: submission.title,
      description: submission.description,
      departmentUnit: submission.departmentUnit,
      inChargeName: submission.inChargeName,
      designation: submission.designation,
      designatedCategory: submission.designatedCategory,
      yearAtAGlance: submission.yearAtAGlance,
    },
    events: submission.events || [],
    achievements: submission.achievements || [],
    photographs: submission.photographs || [],
    wordDocument: submission.wordDocument || null,
    verificationConfirmed: Boolean(submission.verificationConfirmed),
  });

  const resolvedSections = validationSummary?.sections || {};
  const getValid = (key) =>
    resolvedSections[key] !== undefined
      ? resolvedSections[key]
      : fallbackEval.sections.find((s) => s.key === key)?.valid ?? true;

  const validationItems = [
    { key: 'unitDetails', label: 'Unit Details', valid: getValid('unitDetails') },
    {
      key: 'yearHighlights',
      label: 'Year Highlights',
      valid: resolvedSections.yearHighlights ?? getValid('yearHighlights'),
    },
    { key: 'events', label: 'Events', valid: getValid('events') },
    {
      key: 'eventPhotographs',
      label: 'Event Photographs',
      valid: resolvedSections.eventPhotographs ?? resolvedSections.photographs ?? getValid('eventPhotographs'),
    },
    {
      key: 'eventDocuments',
      label: 'Event Documents',
      valid: resolvedSections.eventDocuments ?? getValid('eventDocuments'),
    },
    {
      key: 'eventCharts',
      label: 'Event Charts & Graphs',
      valid: resolvedSections.eventCharts ?? true,
    },
    { key: 'achievements', label: 'Achievements', valid: getValid('achievements') },
    {
      key: 'achievementPhotographs',
      label: 'Achievement Photographs',
      valid: resolvedSections.achievementPhotographs ?? resolvedSections.photographs ?? getValid('achievementPhotographs'),
    },
    {
      key: 'achievementDocuments',
      label: 'Achievement Documents',
      valid: resolvedSections.achievementDocuments ?? getValid('achievementDocuments'),
    },
    {
      key: 'achievementCharts',
      label: 'Achievement Charts & Graphs',
      valid: resolvedSections.achievementCharts ?? true,
    },
    {
      key: 'verification',
      label: 'Verification',
      valid: resolvedSections.verification ?? fallbackEval.verificationValid,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin/submissions"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-tce-primary hover:text-tce-secondary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Submissions</span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-semibold text-slate-600">
            ID: {submission._id}
          </span>
          <StatusBadge status={submission.submissionStatus} />
        </div>
      </div>

      <SubmissionProgressCard submission={submission} />

      {submission.adminRemarks && (
        <AlertBanner variant="info" title="Latest Administrator Remarks">
          {submission.adminRemarks}
        </AlertBanner>
      )}

      {/* Validation Results */}
      <Card
        title="Validation Results"
        subtitle="Server and section-level validation checks prior to editorial decision."
        action={
          <StatusBadge
            variant={validationItems.every((i) => i.valid) ? 'success' : 'warning'}
          >
            {validationItems.every((i) => i.valid) ? 'All Checks Passed' : 'Attention Required'}
          </StatusBadge>
        }
      >
        <div
          className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
          data-testid="admin-validation-results"
        >
          {validationItems.map((item) => (
            <div
              key={item.key}
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                item.valid
                  ? 'border-emerald-200 bg-emerald-50/50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50/60 text-rose-900'
              }`}
            >
              <span className="font-medium">{item.label}</span>
              <StatusBadge variant={item.valid ? 'success' : 'error'}>
                {item.valid ? 'Complete' : 'Incomplete'}
              </StatusBadge>
            </div>
          ))}
        </div>
      </Card>

      {/* Editorial Review Decisions */}
      <Card
        title="Editorial Review Actions"
        subtitle="Approve verified content, request changes from the sector administrator, or reject."
      >
        {isReviewable ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {submission.submissionStatus === 'SUBMITTED' && (
                <SecondaryButton
                  type="button"
                  variant="outline"
                  leftIcon={Clock}
                  disabled={submittingDecision}
                  onClick={() =>
                    executeReviewDecision({
                      newStatus: 'UNDER_REVIEW',
                      remarks: 'Submission marked under editorial review.',
                    })
                  }
                >
                  Mark Under Review
                </SecondaryButton>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <SecondaryButton
                type="button"
                variant="outline"
                leftIcon={XCircle}
                disabled={submittingDecision}
                onClick={() =>
                  setRemarksModal({
                    targetStatus: rejectionStatus,
                    title: 'Reject Submission',
                    remarks: '',
                    error: '',
                  })
                }
                className="border-rose-300 text-rose-700 hover:bg-rose-50"
              >
                Reject
              </SecondaryButton>

              <SecondaryButton
                type="button"
                variant="outline"
                leftIcon={FileEdit}
                disabled={submittingDecision}
                onClick={() =>
                  setRemarksModal({
                    targetStatus: changesStatus,
                    title: 'Request Corrections',
                    remarks: '',
                    error: '',
                  })
                }
                className="border-amber-300 text-amber-800 hover:bg-amber-50"
              >
                Request Corrections
              </SecondaryButton>

              <PrimaryButton
                type="button"
                leftIcon={CheckCircle2}
                disabled={submittingDecision}
                onClick={() => setApproveConfirmOpen(true)}
              >
                Approve
              </PrimaryButton>
            </div>
          </div>
        ) : (
          <AlertBanner
            variant={
              submission.submissionStatus === 'APPROVED'
                ? 'success'
                : ['REJECTED', 'REJECTED_BY_ADMIN', 'REJECTED_BY_SECTOR_ADMIN'].includes(submission.submissionStatus)
                  ? 'error'
                  : 'warning'
            }
            title={`Current Status: ${submission.submissionStatus.replace(/_/g, ' ')}`}
          >
            {submission.submissionStatus === 'APPROVED' &&
              'This submission has been approved and finalized for the 2026 Annual Newsletter.'}
            {['REJECTED', 'REJECTED_BY_ADMIN', 'REJECTED_BY_SECTOR_ADMIN'].includes(submission.submissionStatus) &&
              'This submission was rejected. All submitted files and audit logs remain preserved.'}
            {submission.submissionStatus === 'PUBLISHED' &&
              'This submission has been approved and published.'}
            {submission.submissionStatus === 'PENDING_SECTOR_VERIFICATION' &&
              'This submission is awaiting verification by its assigned sector administrator.'}
            {submission.submissionStatus === 'UNDER_SECTOR_REVIEW' &&
              'The sector administrator is reviewing this submission.'}
            {submission.submissionStatus === 'PENDING_ADMIN_APPROVAL' &&
              'The sector administrator verified this submission. Review it for final approval.'}
            {submission.submissionStatus === 'CHANGES_REQUESTED_BY_ADMIN' &&
              'The sector administrator has been asked to make further changes.'}
            {submission.submissionStatus === 'CHANGES_REQUESTED' &&
              'Corrections have been requested. The department owner can now edit and resubmit this entry.'}
            {submission.submissionStatus === 'DRAFT' &&
              'This submission is still in Draft status and has not been submitted by the department.'}
          </AlertBanner>
        )}
      </Card>

      {/* A. Unit Details */}
      <Card
        title="A. Unit Details"
        subtitle="Department identification, coordinator details, and Year Highlights - JAN 2026 - DEC 2026 narrative."
        action={<StatusBadge variant="info">{yearWords} words</StatusBadge>}
      >
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Department / Unit Name
            </dt>
            <dd className="mt-1 font-semibold text-tce-primary">{submission.departmentUnit}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Newsletter Title</dt>
            <dd className="mt-1 font-semibold text-tce-primary">{submission.title || submission.departmentUnit}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Description</dt>
            <dd className="mt-1 whitespace-pre-wrap text-tce-text">{submission.description || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Designated Category
            </dt>
            <dd className="mt-1 font-medium text-tce-text">{submission.designatedCategory}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Reporting Year
            </dt>
            <dd className="mt-1 font-medium text-tce-text">{submission.reportingYear}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              In-charge Name
            </dt>
            <dd className="mt-1 font-medium text-tce-text">{submission.inChargeName}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Designation
            </dt>
            <dd className="mt-1 font-medium text-tce-text">{submission.designation}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Official Email
            </dt>
            <dd className="mt-1 text-slate-700">{submission.userId?.officialEmail || '—'}</dd>
          </div>
        </dl>

        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Year Highlights - JAN 2026 - DEC 2026
          </p>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-tce-text">
            {submission.yearAtAGlance || 'No summary provided.'}
          </p>
        </div>
      </Card>

      {/* B. Events and Related Content */}
      <Card
        title="B. Events and Related Content"
        subtitle={`${submission.events?.length || 0} departmental event(s) with associated photographs, documents, and charts`}
      >
        {submission.events?.length > 0 ? (
          <div className="space-y-5">
            {submission.events.map((ev, index) => (
              <div
                key={ev._id || index}
                className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-tce-primary" aria-hidden="true" />
                    <h3 className="font-semibold text-tce-primary">
                      {index + 1}. {ev.title}
                    </h3>
                  </div>
                  <StatusBadge variant="neutral">{formatDisplayDate(ev.date)}</StatusBadge>
                </div>

                <dl className="grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                  <div>
                    <dt className="font-semibold text-slate-700">Venue:</dt>
                    <dd>{ev.venue}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-700">Organising Institution:</dt>
                    <dd>{ev.organisingInstitution}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-700">Key Persons:</dt>
                    <dd>{ev.keyPersons}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-700">Designations:</dt>
                    <dd>{ev.designations}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="font-semibold text-slate-700">Participants / Beneficiaries:</dt>
                    <dd>{ev.participantsBeneficiaries}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="font-semibold text-slate-700">Outcome:</dt>
                    <dd className="text-tce-text">{ev.outcome}</dd>
                  </div>
                </dl>

                {/* Event Photographs */}
                {ev.photographs?.length > 0 && (
                  <div className="space-y-2 border-t border-slate-200 pt-3">
                    <p className="text-xs font-semibold text-tce-primary">
                      Event Photographs ({ev.photographs.length})
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {ev.photographs.map((photo, pIdx) => {
                        const qualityStatus = photo.qualityReport?.status || 'PASS';
                        const allFiles = [
                          {
                            slot: 0,
                            label: 'Original Photograph #1',
                            url: resolveApiFileUrl(photo.originalFileUrl),
                            mimeType: photo.mimeType,
                            fileSize: photo.fileSize,
                            width: photo.width,
                            height: photo.height,
                          },
                          ...(photo.additionalOriginalFiles || []).map((extra, eIdx) => ({
                            slot: eIdx + 1,
                            label: `Original Photograph #${eIdx + 2}`,
                            url: resolveApiFileUrl(extra.originalFileUrl),
                            mimeType: extra.mimeType,
                            fileSize: extra.fileSize,
                            width: extra.width,
                            height: extra.height,
                          })),
                        ].filter((f) => f.url);

                        return (
                          <div
                            key={photo._id || pIdx}
                            className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-tce-primary">{photo.title}</span>
                              <StatusBadge
                                variant={
                                  qualityStatus === 'PASS'
                                    ? 'success'
                                    : qualityStatus === 'WARNING'
                                      ? 'warning'
                                      : 'error'
                                }
                              >
                                Quality: {qualityStatus}
                              </StatusBadge>
                            </div>
                            {allFiles.map((file) => {
                              const dlKey = `ev-photo-${ev._id}-${photo._id}-${file.slot}`;
                              return (
                                <div key={file.slot} className="space-y-1.5">
                                  <img
                                    src={file.url}
                                    alt={`${photo.title} (${file.label})`}
                                    loading="lazy"
                                    className="h-36 w-full rounded bg-slate-100 object-cover"
                                  />
                                  <p className="text-[11px] text-slate-500">
                                    {file.width} × {file.height} px • {formatFileSize(file.fileSize)}
                                  </p>
                                  <div className="flex flex-wrap gap-2">
                                    <SecondaryButton
                                      size="sm"
                                      variant="outline"
                                      leftIcon={Eye}
                                      onClick={() =>
                                        setPreviewPhoto({
                                          title: `${photo.title} — ${file.label}`,
                                          url: file.url,
                                          caption: '',
                                          meta: `${file.width} × ${file.height} px • ${formatFileSize(file.fileSize)}`,
                                        })
                                      }
                                    >
                                      View
                                    </SecondaryButton>
                                    <SecondaryButton
                                      size="sm"
                                      variant="teal"
                                      leftIcon={Download}
                                      isLoading={downloadingKey === dlKey}
                                      onClick={() =>
                                        handleAuthorizedDownload('photograph', {
                                          parentType: 'events',
                                          parentId: ev._id,
                                          itemId: photo._id,
                                          slot: file.slot,
                                          key: dlKey,
                                        })
                                      }
                                    >
                                      Download Original
                                    </SecondaryButton>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Event Related Documents */}
                {ev.documents?.length > 0 && (
                  <div className="space-y-2 border-t border-slate-200 pt-3">
                    <p className="text-xs font-semibold text-tce-primary">
                      Related Documents ({ev.documents.length})
                    </p>
                    <div className="space-y-2">
                      {ev.documents.map((doc, dIdx) => {
                        const dlKey = `ev-doc-${ev._id}-${doc._id || dIdx}`;
                        return (
                          <div
                            key={doc._id || dIdx}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
                          >
                            <div>
                              <p className="font-medium text-tce-primary">
                                {doc.title && doc.title !== doc.originalFileName
                                  ? `${doc.title} (${doc.originalFileName})`
                                  : doc.originalFileName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {formatFileSize(doc.fileSize)}
                                {doc.pageCount ? ` • ${doc.pageCount} page(s)` : ''}
                              </p>
                            </div>
                            <SecondaryButton
                              size="sm"
                              variant="teal"
                              leftIcon={Download}
                              isLoading={downloadingKey === dlKey}
                              onClick={() =>
                                handleAuthorizedDownload('document', {
                                  parentType: 'events',
                                  parentId: ev._id,
                                  itemId: doc._id,
                                  key: dlKey,
                                })
                              }
                            >
                              Download
                            </SecondaryButton>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Event Charts */}
                {ev.charts?.length > 0 && (
                  <div className="space-y-2 border-t border-slate-200 pt-3">
                    <p className="text-xs font-semibold text-tce-primary">
                      Event Charts & Graphs ({ev.charts.length})
                    </p>
                    <div className="space-y-2">
                      {ev.charts.map((chart, cIdx) => {
                        const chartKey = `ev-chart-${ev._id}-${chart._id || cIdx}`;
                        return (
                          <div
                            key={chart._id || cIdx}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-tce-primary">
                                [{chart.chartType || 'Bar Chart'}] {chart.chartTitle || 'Chart'}
                              </p>
                              <p className="text-slate-600">
                                {chart.reportingPeriod ? `Period: ${chart.reportingPeriod}` : ''}
                                {chart.reportingPeriod && chart.verifiedSource ? ' • ' : ''}
                                {chart.verifiedSource ? `Source: ${chart.verifiedSource}` : ''}
                              </p>
                              {chart.oneLineTakeaway && (
                                <p className="text-tce-text">{chart.oneLineTakeaway}</p>
                              )}
                            </div>
                            {chart.excelFile?.fileUrl && (
                              <SecondaryButton
                                size="sm"
                                variant="teal"
                                leftIcon={Download}
                                isLoading={downloadingKey === chartKey}
                                onClick={() =>
                                  handleAuthorizedDownload('chart', {
                                    parentType: 'events',
                                    parentId: ev._id,
                                    itemId: chart._id,
                                    key: chartKey,
                                  })
                                }
                              >
                                Download Excel
                              </SecondaryButton>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No events recorded"
            description="No departmental events were included in this submission."
          />
        )}
      </Card>

      {/* C. Achievements and Related Content */}
      <Card
        title="C. Achievements and Related Content"
        subtitle={`${submission.achievements?.length || 0} achievement(s) with associated photographs, documents, and charts`}
      >
        {submission.achievements?.length > 0 ? (
          <div className="space-y-5">
            {submission.achievements.map((ach, index) => {
              const period = ach.reportingPeriod || formatDisplayDate(ach.date) || '—';
              const badgeText = ach.achievementCategory || ach.rankPosition || ach.rankPrize;
              const optFields = [
                ['Category', ach.achievementCategory],
                ['Students Participated', ach.studentsParticipated],
                ['Faculty Participated', ach.facultyParticipated],
                ['Participants / Beneficiaries', ach.participantsBeneficiaries],
                ['Organised By', ach.organisedBy],
                ['Awarding Institution', ach.awardingInstitution],
                ['Award / Recognition Details', ach.awardRecognitionDetails],
                ['Rank / Position', ach.rankPosition || ach.rankPrize],
                ['Prize Details', ach.prizeDetails],
                ['Place / Location', ach.place],
                ['Key Persons / Coordinators', ach.keyPersons || ach.recipientName],
                ['Designation', ach.designation],
                ['Additional Remarks', ach.additionalRemarks],
              ].filter(([, val]) => Boolean(String(val || '').trim()));

              return (
                <div
                  key={ach._id || index}
                  className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 text-tce-secondary" aria-hidden="true" />
                      <h3 className="font-semibold text-tce-primary">
                        {index + 1}. {ach.achievementTitle}
                      </h3>
                    </div>
                    {badgeText && <StatusBadge variant="accent">{badgeText}</StatusBadge>}
                  </div>

                  <dl className="grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                    <div>
                      <dt className="font-semibold text-slate-700">Date or Reporting Period:</dt>
                      <dd>{period}</dd>
                    </div>
                    {optFields.map(([label, val]) => (
                      <div key={label}>
                        <dt className="font-semibold text-slate-700">{label}:</dt>
                        <dd>{val}</dd>
                      </div>
                    ))}
                    <div className="sm:col-span-2">
                      <dt className="font-semibold text-slate-700">Description / Details:</dt>
                      <dd className="whitespace-pre-line text-tce-text">{ach.description}</dd>
                    </div>
                  </dl>

                  {/* Achievement Photographs */}
                  {ach.photographs?.length > 0 && (
                    <div className="space-y-2 border-t border-slate-200 pt-3">
                      <p className="text-xs font-semibold text-tce-primary">
                        Achievement Photographs ({ach.photographs.length})
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {ach.photographs.map((photo, pIdx) => {
                          const qualityStatus = photo.qualityReport?.status || 'PASS';
                          const allFiles = [
                            {
                              slot: 0,
                              label: 'Original Photograph #1',
                              url: resolveApiFileUrl(photo.originalFileUrl),
                              mimeType: photo.mimeType,
                              fileSize: photo.fileSize,
                              width: photo.width,
                              height: photo.height,
                            },
                            ...(photo.additionalOriginalFiles || []).map((extra, eIdx) => ({
                              slot: eIdx + 1,
                              label: `Original Photograph #${eIdx + 2}`,
                              url: resolveApiFileUrl(extra.originalFileUrl),
                              mimeType: extra.mimeType,
                              fileSize: extra.fileSize,
                              width: extra.width,
                              height: extra.height,
                            })),
                          ].filter((f) => f.url);

                          return (
                            <div
                              key={photo._id || pIdx}
                              className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-tce-primary">{photo.title}</span>
                                <StatusBadge
                                  variant={
                                    qualityStatus === 'PASS'
                                      ? 'success'
                                      : qualityStatus === 'WARNING'
                                        ? 'warning'
                                        : 'error'
                                  }
                                >
                                  Quality: {qualityStatus}
                                </StatusBadge>
                              </div>
                              <p className="text-[11px] text-slate-600">
                                {formatDisplayDate(photo.date)} • {photo.venue} •{' '}
                                {photo.namesAndDesignations}
                              </p>
                              <p className="text-slate-700">{photo.caption}</p>
                              {allFiles.map((file) => {
                                const dlKey = `ach-photo-${ach._id}-${photo._id}-${file.slot}`;
                                return (
                                  <div key={file.slot} className="space-y-1.5">
                                    <img
                                      src={file.url}
                                      alt={`${photo.title} (${file.label})`}
                                      loading="lazy"
                                      className="h-36 w-full rounded bg-slate-100 object-cover"
                                    />
                                    <p className="text-[11px] text-slate-500">
                                      {file.width} × {file.height} px • {formatFileSize(file.fileSize)}
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                      <SecondaryButton
                                        size="sm"
                                        variant="outline"
                                        leftIcon={Eye}
                                        onClick={() =>
                                          setPreviewPhoto({
                                            title: `${photo.title} — ${file.label}`,
                                            url: file.url,
                                            caption: photo.caption,
                                            meta: `${file.width} × ${file.height} px • ${formatFileSize(file.fileSize)}`,
                                          })
                                        }
                                      >
                                        View
                                      </SecondaryButton>
                                      <SecondaryButton
                                        size="sm"
                                        variant="teal"
                                        leftIcon={Download}
                                        isLoading={downloadingKey === dlKey}
                                        onClick={() =>
                                          handleAuthorizedDownload('photograph', {
                                            parentType: 'achievements',
                                            parentId: ach._id,
                                            itemId: photo._id,
                                            slot: file.slot,
                                            key: dlKey,
                                          })
                                        }
                                      >
                                        Download Original
                                      </SecondaryButton>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Achievement Related Documents */}
                  {ach.documents?.length > 0 && (
                    <div className="space-y-2 border-t border-slate-200 pt-3">
                      <p className="text-xs font-semibold text-tce-primary">
                        Related Documents ({ach.documents.length})
                      </p>
                      <div className="space-y-2">
                        {ach.documents.map((doc, dIdx) => {
                          const dlKey = `ach-doc-${ach._id}-${doc._id || dIdx}`;
                          return (
                            <div
                              key={doc._id || dIdx}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
                            >
                              <div>
                                <p className="font-medium text-tce-primary">
                                  {doc.title && doc.title !== doc.originalFileName
                                    ? `${doc.title} (${doc.originalFileName})`
                                    : doc.originalFileName}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {formatFileSize(doc.fileSize)}
                                </p>
                              </div>
                              <SecondaryButton
                                size="sm"
                                variant="teal"
                                leftIcon={Download}
                                isLoading={downloadingKey === dlKey}
                                onClick={() =>
                                  handleAuthorizedDownload('document', {
                                    parentType: 'achievements',
                                    parentId: ach._id,
                                    itemId: doc._id,
                                    key: dlKey,
                                  })
                                }
                              >
                                Download
                              </SecondaryButton>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Achievement Charts */}
                  {ach.charts?.length > 0 && (
                    <div className="space-y-2 border-t border-slate-200 pt-3">
                      <p className="text-xs font-semibold text-tce-primary">
                        Achievement Charts & Graphs ({ach.charts.length})
                      </p>
                      <div className="space-y-2">
                        {ach.charts.map((chart, cIdx) => {
                          const chartKey = `ach-chart-${ach._id}-${chart._id || cIdx}`;
                          return (
                            <div
                              key={chart._id || cIdx}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
                            >
                              <div>
                                <p className="font-semibold text-tce-primary">
                                  [{chart.chartType || 'Bar Chart'}] {chart.chartTitle || chart.chartCategory || 'Chart'}
                                </p>
                                <p className="text-slate-600">
                                  {chart.reportingPeriod ? `Period: ${chart.reportingPeriod}` : ''}
                                  {chart.reportingPeriod && chart.verifiedSource ? ' • ' : ''}
                                  {chart.verifiedSource ? `Source: ${chart.verifiedSource}` : ''}
                                </p>
                                {chart.oneLineTakeaway && (
                                  <p className="text-tce-text">{chart.oneLineTakeaway}</p>
                                )}
                              </div>
                              {chart.excelFile?.fileUrl && (
                                <SecondaryButton
                                  size="sm"
                                  variant="teal"
                                  leftIcon={Download}
                                  isLoading={downloadingKey === chartKey}
                                  onClick={() =>
                                    handleAuthorizedDownload('chart', {
                                      parentType: 'achievements',
                                      parentId: ach._id,
                                      itemId: chart._id,
                                      key: chartKey,
                                    })
                                  }
                                >
                                  Download Excel
                                </SecondaryButton>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title="No achievements recorded"
            description="No institutional or student achievements were included in this submission."
          />
        )}
      </Card>

      {/* Legacy Top-Level Attachments (shown only if present on older pre-restructure submissions) */}
      {submission.photographs?.length > 0 && (
        <Card
          title="Legacy Photograph Details & Uploaded Original Photographs"
          subtitle={`${submission.photographs.length} photograph entry/entries with technical metadata and authorized download access`}
        >
          <div className="space-y-5">
            {submission.photographs.map((photo, index) => {
              const captionWords = countWords(photo.caption || '');
              const qualityStatus = photo.qualityReport?.status || 'PASS';
              const allFiles = [
                {
                  slot: 0,
                  label: 'Original Photograph #1',
                  url: resolveApiFileUrl(photo.originalFileUrl),
                  mimeType: photo.mimeType,
                  fileSize: photo.fileSize,
                  width: photo.width,
                  height: photo.height,
                  dpiX: photo.qualityReport?.dpiX,
                  dpiY: photo.qualityReport?.dpiY,
                },
                ...(photo.additionalOriginalFiles || []).map((extra, extraIdx) => ({
                  slot: extraIdx + 1,
                  label: `Original Photograph #${extraIdx + 2}`,
                  url: resolveApiFileUrl(extra.originalFileUrl),
                  mimeType: extra.mimeType,
                  fileSize: extra.fileSize,
                  width: extra.width,
                  height: extra.height,
                })),
              ].filter((f) => f.url);

              return (
                <div
                  key={photo._id || index}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Camera className="h-4 w-4 text-tce-primary" aria-hidden="true" />
                      <h3 className="text-sm font-semibold text-tce-primary">
                        Entry #{index + 1}: {photo.title}
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        variant={
                          qualityStatus === 'PASS'
                            ? 'success'
                            : qualityStatus === 'WARNING'
                              ? 'warning'
                              : 'error'
                        }
                      >
                        Quality: {qualityStatus}
                      </StatusBadge>
                      <StatusBadge variant="neutral">Caption: {captionWords} words</StatusBadge>
                    </div>
                  </div>

                  {(photo.isScreenshotWarning || photo.qualityReport?.requiresAdminReview) && (
                    <AlertBanner variant="warning" title="Editorial Quality Note" className="mt-3">
                      <div className="flex items-start gap-2 text-xs">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          {photo.reviewWarningNote ||
                            'Automated validation flagged low sharpness, lighting, or potential screenshot traits.'}
                        </span>
                      </div>
                    </AlertBanner>
                  )}

                  <dl className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                    <div>
                      <dt className="font-semibold text-slate-700">Date & Venue:</dt>
                      <dd>
                        {formatDisplayDate(photo.date)} • {photo.venue}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-700">Names & Designations:</dt>
                      <dd>{photo.namesAndDesignations}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="font-semibold text-slate-700">Significance:</dt>
                      <dd>{photo.significance}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="font-semibold text-slate-700">Caption:</dt>
                      <dd className="text-tce-text">{photo.caption}</dd>
                    </div>
                  </dl>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {allFiles.map((file) => {
                      const dlKey = `photo-${photo._id}-${file.slot}`;
                      return (
                        <div
                          key={file.slot}
                          className="overflow-hidden rounded-lg border border-slate-200 bg-white"
                        >
                          <img
                            src={file.url}
                            alt={`${photo.title} (${file.label})`}
                            loading="lazy"
                            className="h-44 w-full bg-slate-100 object-cover"
                          />
                          <div className="space-y-2 p-3">
                            <p className="text-xs font-semibold text-tce-primary">{file.label}</p>
                            <p className="text-[11px] text-slate-500">
                              {file.width} × {file.height} px • {formatFileSize(file.fileSize)} •{' '}
                              {file.mimeType}
                              {file.dpiX ? ` • ${file.dpiX} DPI` : ''}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <SecondaryButton
                                size="sm"
                                variant="outline"
                                leftIcon={Eye}
                                onClick={() =>
                                  setPreviewPhoto({
                                    title: `${photo.title} — ${file.label}`,
                                    url: file.url,
                                    caption: photo.caption,
                                    meta: `${file.width} × ${file.height} px • ${formatFileSize(file.fileSize)}`,
                                  })
                                }
                              >
                                View Photo
                              </SecondaryButton>

                              <SecondaryButton
                                size="sm"
                                variant="teal"
                                leftIcon={Download}
                                isLoading={downloadingKey === dlKey}
                                onClick={() =>
                                  handleAuthorizedDownload('photograph', {
                                    itemId: photo._id,
                                    slot: file.slot,
                                    key: dlKey,
                                  })
                                }
                              >
                                Download Original
                              </SecondaryButton>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {submission.wordDocument?.fileUrl && (
        <Card
          title="Legacy Word Document"
          subtitle="One A4-page departmental newsletter summary (.docx)"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-start gap-3">
              <FileText className="mt-0.5 h-6 w-6 shrink-0 text-tce-primary" aria-hidden="true" />
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-tce-primary">
                  {submission.wordDocument.originalFileName}
                </p>
                <p className="text-xs text-slate-600">
                  Size: {formatFileSize(submission.wordDocument.fileSize)} • Pages:{' '}
                  {submission.wordDocument.pageCount ?? 'Unknown'} • A4 Check:{' '}
                  {submission.wordDocument.isA4Size === false ? 'Non-A4 Warning' : 'A4 Verified'}
                </p>
                {submission.wordDocument.warnings?.length > 0 && (
                  <p className="text-xs text-amber-700">
                    Warning: {submission.wordDocument.warnings.join(' ')}
                  </p>
                )}
              </div>
            </div>

            <SecondaryButton
              size="sm"
              variant="teal"
              leftIcon={Download}
              isLoading={downloadingKey === 'word'}
              onClick={() => handleAuthorizedDownload('word', { key: 'word' })}
            >
              Download Word Document
            </SecondaryButton>
          </div>
        </Card>
      )}

      {(submission.statisticalTables?.length > 0 ||
        submission.statisticalFile?.fileUrl ||
        submission.chartEntries?.length > 0) && (
        <Card
          title="Legacy Supporting Data"
          subtitle="Archived statistical tables, Excel source files, and chart workbooks."
        >
          <div className="space-y-4 text-sm">
            {submission.statisticalTables?.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-tce-primary">
                    <tr>
                      <th className="px-3 py-2">Table</th>
                      <th className="px-3 py-2">Period</th>
                      <th className="px-3 py-2">Indicator</th>
                      <th className="px-3 py-2">Value</th>
                      <th className="px-3 py-2">Unit</th>
                      <th className="px-3 py-2">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {submission.statisticalTables.map((row, idx) => (
                      <tr key={row._id || idx}>
                        <td className="px-3 py-2 font-medium">{row.tableTitle}</td>
                        <td className="px-3 py-2">{row.reportingPeriod}</td>
                        <td className="px-3 py-2">{row.indicator}</td>
                        <td className="px-3 py-2 font-semibold text-tce-primary">{row.value}</td>
                        <td className="px-3 py-2">{row.unit || '—'}</td>
                        <td className="px-3 py-2">{row.verifiedSource || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {submission.statisticalFile?.fileUrl && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="h-5 w-5 text-tce-secondary" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-tce-primary">
                      Statistical File: {submission.statisticalFile.originalFileName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatFileSize(submission.statisticalFile.fileSize)}
                    </p>
                  </div>
                </div>
                <SecondaryButton
                  size="sm"
                  variant="teal"
                  leftIcon={Download}
                  isLoading={downloadingKey === 'statistical'}
                  onClick={() => handleAuthorizedDownload('statistical', { key: 'statistical' })}
                >
                  Download Statistical File
                </SecondaryButton>
              </div>
            )}

            {submission.chartEntries?.length > 0 && (
              <div className="space-y-3">
                {submission.chartEntries.map((chart, idx) => {
                  const chartKey = `chart-${chart._id || idx}`;
                  return (
                    <div
                      key={chart._id || idx}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
                    >
                      <div>
                        <p className="font-semibold text-tce-primary">
                          {chart.chartTitle} ({chart.chartType})
                        </p>
                        <p className="text-xs text-slate-600">
                          Period: {chart.reportingPeriod || '—'} • Source:{' '}
                          {chart.verifiedSource || '—'}
                        </p>
                        {chart.oneLineTakeaway && (
                          <p className="mt-1 text-xs text-tce-text">
                            Takeaway: {chart.oneLineTakeaway}
                          </p>
                        )}
                        {chart.excelFile?.originalFileName && (
                          <p className="mt-1 text-xs text-slate-500">
                            Excel Source: {chart.excelFile.originalFileName} (
                            {formatFileSize(chart.excelFile.fileSize)})
                          </p>
                        )}
                      </div>

                      {chart.excelFile?.fileUrl && (
                        <SecondaryButton
                          size="sm"
                          variant="teal"
                          leftIcon={Download}
                          isLoading={downloadingKey === chartKey}
                          onClick={() =>
                            handleAuthorizedDownload('chart', {
                              itemId: chart._id,
                              key: chartKey,
                            })
                          }
                        >
                          Download Chart Excel
                        </SecondaryButton>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* D. Verification Statement */}
      <Card
        title="D. Verification Statement"
        subtitle="Head / In-charge declaration recorded prior to submission."
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
            submission.verificationConfirmed
              ? 'border-emerald-200 bg-emerald-50/50'
              : 'border-amber-200 bg-amber-50/50'
          }`}
        >
          <div className="flex items-start gap-3">
            {submission.verificationConfirmed ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
            )}
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-tce-primary">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{VERIFICATION_STATEMENT}</span>
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {submission.verificationConfirmed
                  ? `Confirmed on ${formatDisplayDateTime(submission.verificationConfirmedAt)}`
                  : 'Verification checkbox has not yet been confirmed by the unit.'}
              </p>
            </div>
          </div>

          <StatusBadge variant={submission.verificationConfirmed ? 'success' : 'warning'}>
            {submission.verificationConfirmed ? 'Verified & Confirmed' : 'Pending Verification'}
          </StatusBadge>
        </div>
      </Card>

      <Card
        title="Original Submission & Revisions"
        subtitle="Immutable snapshots show the submitter's original content and each sector administrator edit."
      >
        {versions.length ? (
          <ol className="space-y-3">
            {versions.map((version) => (
              <li key={version._id} className="rounded-lg border border-slate-200 p-3">
                <p className="text-sm font-semibold text-tce-primary">
                  {version.changeType.replace(/_/g, ' ')} · {version.actorRole} · {formatDisplayDateTime(version.createdAt)}
                  {version.actorId?.inChargeName ? ` · ${version.actorId.inChargeName}` : ''}
                </p>
                <p className="mt-1 text-sm font-medium">{version.snapshot?.title || version.snapshot?.departmentUnit || submission.departmentUnit}</p>
                {version.snapshot?.description && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{version.snapshot.description}</p>}
                {version.snapshot?.yearAtAGlance && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{version.snapshot.yearAtAGlance}</p>}
                {version.previousSnapshot && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer font-medium text-tce-secondary">Compare with previous content</summary>
                    <p className="mt-2 text-slate-600">Previous title: {version.previousSnapshot.title || version.previousSnapshot.departmentUnit}</p>
                    <p className="whitespace-pre-wrap text-slate-600">Previous description: {version.previousSnapshot.description || '—'}</p>
                  </details>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-slate-500">{versionsError || 'No content snapshots are available for this submission.'}</p>
        )}
      </Card>

      {/* Editorial Review History */}
      <Card
        title="Editorial Review Audit History"
        subtitle="Immutable chronological log of administrative status changes."
      >
        {logs.length > 0 ? (
          <ol className="space-y-3" data-testid="admin-review-history">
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
                    {formatDisplayDateTime(entry.timestamp || entry.createdAt)}
                  </span>
                </div>
                {entry.remarks && <p className="mt-2 text-sm text-tce-text">{entry.remarks}</p>}
                {(entry.actorId?.inChargeName || entry.adminId?.inChargeName) && (
                  <p className="mt-1 text-xs text-slate-500">
                    Reviewed by {entry.actorId?.inChargeName || entry.adminId?.inChargeName}
                    {(entry.actorId?.designation || entry.adminId?.designation)
                      ? ` (${entry.actorId?.designation || entry.adminId?.designation})`
                      : ''}
                    {entry.actorRole ? ` · ${entry.actorRole}` : ''}
                  </p>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-slate-500">No editorial review decisions recorded yet.</p>
        )}
      </Card>

      {submission.submissionStatus === 'APPROVED' && (
        <Card title="Publication">
          <PrimaryButton
            type="button"
            leftIcon={CheckCircle2}
            disabled={submittingDecision}
            onClick={() => executeReviewDecision({ newStatus: 'PUBLISHED', remarks: '' })}
          >
            Publish Approved Newsletter
          </PrimaryButton>
        </Card>
      )}

      <ConfirmationDialog
        isOpen={approveConfirmOpen}
        onClose={() => {
          if (!submittingDecision) setApproveConfirmOpen(false);
        }}
        isLoading={submittingDecision}
        title="Approve Newsletter Submission?"
        message={`Confirm editorial approval for ${submission.departmentUnit}. The submission status will become APPROVED and the department coordinator will be notified.`}
        confirmLabel="Confirm Approval"
        onConfirm={() => executeReviewDecision({ newStatus: 'APPROVED', remarks: '' })}
      />

      <Modal
        isOpen={Boolean(remarksModal)}
        onClose={() => {
          if (!submittingDecision) setRemarksModal(null);
        }}
        title={remarksModal?.title || 'Editorial Decision'}
        description={
          ['REJECTED', 'REJECTED_BY_ADMIN'].includes(remarksModal?.targetStatus)
            ? 'Provide clear rejection reasons. Rejected submissions retain all uploaded files and review history.'
            : 'Specify required corrections. The department owner will regain edit access to revise and resubmit.'
        }
        size="md"
      >
        {remarksModal && (
          <form onSubmit={handleSubmitRemarksModal} noValidate className="space-y-4">
            <FormTextarea
              label={
                ['REJECTED', 'REJECTED_BY_ADMIN'].includes(remarksModal.targetStatus)
                  ? 'Rejection Remarks'
                  : 'Correction Remarks'
              }
              required
              rows={4}
              value={remarksModal.remarks}
              error={remarksModal.error}
              placeholder={
                ['REJECTED', 'REJECTED_BY_ADMIN'].includes(remarksModal.targetStatus)
                  ? 'Explain why this submission is rejected...'
                  : 'Describe what needs to be corrected before resubmission...'
              }
              onChange={(e) =>
                setRemarksModal((prev) =>
                  prev ? { ...prev, remarks: e.target.value, error: '' } : null,
                )
              }
            />

            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-3">
              <SecondaryButton
                type="button"
                variant="outline"
                disabled={submittingDecision}
                onClick={() => setRemarksModal(null)}
              >
                Cancel
              </SecondaryButton>
              <PrimaryButton type="submit" isLoading={submittingDecision}>
                {['REJECTED', 'REJECTED_BY_ADMIN'].includes(remarksModal.targetStatus)
                  ? 'Confirm Rejection'
                  : 'Send Correction Request'}
              </PrimaryButton>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(previewPhoto)}
        onClose={() => setPreviewPhoto(null)}
        title={previewPhoto?.title || 'Photograph Preview'}
        size="lg"
      >
        {previewPhoto && (
          <div className="space-y-3">
            <img
              src={previewPhoto.url}
              alt={previewPhoto.title}
              className="max-h-[65vh] w-full rounded-lg bg-slate-100 object-contain"
            />
            <p className="text-xs font-medium text-slate-500">{previewPhoto.meta}</p>
            <p className="text-sm text-tce-text">{previewPhoto.caption}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
