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

  const handleAuthorizedDownload = async (assetType, { itemId, slot, key } = {}) => {
    const busyKey = key || `${assetType}-${itemId || 'primary'}-${slot ?? 0}`;
    setDownloadingKey(busyKey);
    try {
      const res = await fetchAdminAuthorizedDownload(id, assetType, { itemId, slot });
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

  const resolvedSections = validationSummary?.sections || {
    unitDetails: fallbackEval.sections.find((s) => s.key === 'unitDetails')?.valid ?? false,
    events: fallbackEval.sections.find((s) => s.key === 'events')?.valid ?? false,
    achievements: fallbackEval.sections.find((s) => s.key === 'achievements')?.valid ?? false,
    photographs: fallbackEval.sections.find((s) => s.key === 'photographs')?.valid ?? false,
    document: fallbackEval.sections.find((s) => s.key === 'document')?.valid ?? false,
    verification: fallbackEval.sections.find((s) => s.key === 'verification')?.valid ?? false,
  };

  const validationItems = [
    { key: 'unitDetails', label: 'Unit Details', valid: resolvedSections.unitDetails },
    { key: 'events', label: 'Events', valid: resolvedSections.events },
    { key: 'achievements', label: 'Achievements', valid: resolvedSections.achievements },
    { key: 'photographs', label: 'Photographs', valid: resolvedSections.photographs },
    { key: 'document', label: 'Word Document', valid: resolvedSections.document },
    { key: 'verification', label: 'Verification', valid: resolvedSections.verification },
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
        subtitle="Department identification, coordinator details, and Year at a Glance narrative."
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
            Year at a Glance
          </p>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-tce-text">
            {submission.yearAtAGlance || 'No summary provided.'}
          </p>
        </div>
      </Card>

      {/* B. Events */}
      <Card
        title="B. Events"
        subtitle={`${submission.events?.length || 0} departmental event(s) reported`}
      >
        {submission.events?.length > 0 ? (
          <div className="space-y-4">
            {submission.events.map((ev, index) => (
              <div
                key={ev._id || index}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-tce-primary" aria-hidden="true" />
                    <h3 className="font-semibold text-tce-primary">{ev.title}</h3>
                  </div>
                  <StatusBadge variant="neutral">{formatDisplayDate(ev.date)}</StatusBadge>
                </div>

                <dl className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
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

      {/* C. Achievements */}
      <Card
        title="C. Achievements"
        subtitle={`${submission.achievements?.length || 0} achievement(s) reported`}
      >
        {submission.achievements?.length > 0 ? (
          <div className="space-y-4">
            {submission.achievements.map((ach, index) => (
              <div
                key={ach._id || index}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award className="h-4 w-4 text-tce-secondary" aria-hidden="true" />
                    <h3 className="font-semibold text-tce-primary">{ach.achievementTitle}</h3>
                  </div>
                  <StatusBadge variant="accent">{ach.rankPrize}</StatusBadge>
                </div>

                <dl className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                  <div>
                    <dt className="font-semibold text-slate-700">Recipient Name:</dt>
                    <dd>{ach.recipientName}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-700">Designation:</dt>
                    <dd>{ach.designation}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-700">Awarding Institution:</dt>
                    <dd>{ach.awardingInstitution}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-700">Date & Place:</dt>
                    <dd>
                      {formatDisplayDate(ach.date)} • {ach.place}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="font-semibold text-slate-700">Description:</dt>
                    <dd className="text-tce-text">{ach.description}</dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No achievements recorded"
            description="No institutional or student achievements were included in this submission."
          />
        )}
      </Card>

      {/* D & E. Photograph Details + Uploaded Original Photographs */}
      <Card
        title="D & E. Photograph Details & Uploaded Original Photographs"
        subtitle={`${submission.photographs?.length || 0} photograph entry/entries with technical metadata and authorized download access`}
      >
        {submission.photographs?.length > 0 ? (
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
        ) : (
          <EmptyState
            title="No photographs uploaded"
            description="No photograph entries were attached to this submission."
          />
        )}
      </Card>

      {/* F. Word Document */}
      <Card
        title="F. Word Document"
        subtitle="One A4-page departmental newsletter summary (.docx)"
      >
        {submission.wordDocument?.fileUrl ? (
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
        ) : (
          <EmptyState
            title="No Word document uploaded"
            description="The department has not uploaded an A4 Word document yet."
          />
        )}
      </Card>

      {/* G. Supporting Data */}
      <Card
        title="G. Supporting Data"
        subtitle="Preserved supporting option, editable statistics, Excel source files, and chart workbooks."
      >
        <div className="space-y-4 text-sm">
          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Supporting Data Option
            </span>
            <StatusBadge variant="neutral">
              {submission.supportingDataOption || 'None'}
            </StatusBadge>
          </div>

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
                        Period: {chart.reportingPeriod || '—'} • Units: {chart.units || '—'} •
                        Source: {chart.verifiedSource || '—'}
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

          {!submission.statisticalTables?.length &&
            !submission.statisticalFile?.fileUrl &&
            !submission.chartEntries?.length && (
              <p className="text-xs text-slate-500">
                No additional statistical tables or Excel chart files uploaded.
              </p>
            )}
        </div>
      </Card>

      {/* H. Verification Statement */}
      <Card
        title="H. Verification Statement"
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
