import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileEdit, Play, Save, XCircle } from 'lucide-react';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { Card } from '../../components/common/Card.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { FormInput } from '../../components/forms/FormInput.jsx';
import { FormTextarea } from '../../components/forms/FormTextarea.jsx';
import { PrimaryButton } from '../../components/ui/PrimaryButton.jsx';
import { SecondaryButton } from '../../components/ui/SecondaryButton.jsx';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton.jsx';
import { fetchSubmissionLogs } from '../../services/submission.service.js';
import {
  fetchSectorSubmission,
  fetchSectorSubmissionVersions,
  submitSectorReviewAction,
  updateSectorSubItem,
  updateSectorSubmission,
} from '../../services/sector.service.js';
import { formatDisplayDateTime } from '../../utils/formatters.js';
import { notify } from '../../utils/toast.js';
import { resolveApiFileUrl } from '../../services/api.js';

const EDITABLE_FIELDS = [
  ['title', 'Newsletter title'],
  ['description', 'Description'],
  ['departmentUnit', 'Department / Unit'],
  ['inChargeName', 'In-charge name'],
  ['designation', 'Designation'],
  ['reportingYear', 'Reporting year'],
  ['yearAtAGlance', 'Year at a Glance'],
];

const RECORD_FIELDS = {
  events: [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'title', label: 'Event title' },
    { key: 'venue', label: 'Venue' },
    { key: 'organisingInstitution', label: 'Organising institution' },
    { key: 'keyPersons', label: 'Key persons' },
    { key: 'designations', label: 'Designations' },
    { key: 'participantsBeneficiaries', label: 'Participants / beneficiaries' },
    { key: 'outcome', label: 'Outcome', type: 'textarea' },
  ],
  achievements: [
    { key: 'achievementTitle', label: 'Achievement title' },
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'recipientName', label: 'Recipient name' },
    { key: 'designation', label: 'Designation' },
    { key: 'awardingInstitution', label: 'Awarding institution' },
    { key: 'rankPrize', label: 'Rank / prize' },
    { key: 'place', label: 'Place' },
    { key: 'description', label: 'Description', type: 'textarea' },
  ],
};

function formatDateInput(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

export function SectorSubmissionDetailPage() {
  const { id } = useParams();
  const [submission, setSubmission] = useState(null);
  const [versions, setVersions] = useState([]);
  const [logs, setLogs] = useState([]);
  const [values, setValues] = useState({});
  const [recordEdits, setRecordEdits] = useState({ events: {}, achievements: {} });
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [submissionResponse, versionsResponse, logsResponse] = await Promise.all([
        fetchSectorSubmission(id),
        fetchSectorSubmissionVersions(id),
        fetchSubmissionLogs(id),
      ]);
      const current = submissionResponse?.data?.submission;
      setSubmission(current || null);
      setValues(Object.fromEntries(EDITABLE_FIELDS.map(([key]) => [key, current?.[key] ?? ''])));
      setRecordEdits(
        Object.fromEntries(
          Object.entries(RECORD_FIELDS).map(([collection, fields]) => [
            collection,
            Object.fromEntries(
              (current?.[collection] || []).map((item) => [
                item._id,
                Object.fromEntries(
                  fields.map(({ key, type }) => [
                    key,
                    type === 'date' ? formatDateInput(item[key]) : item[key] ?? '',
                  ]),
                ),
              ]),
            ),
          ]),
        ),
      );
      setVersions(versionsResponse?.data?.versions || []);
      setLogs(logsResponse?.data?.logs || []);
    } catch (requestError) {
      setError(requestError.normalizedMessage || 'Unable to load the assigned submission.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const saveContent = async () => {
    setSaving(true);
    try {
      const response = await updateSectorSubmission(id, values);
      setSubmission(response?.data?.submission || submission);
      const history = await fetchSectorSubmissionVersions(id);
      setVersions(history?.data?.versions || []);
      notify.success('Sector review draft saved');
    } catch (requestError) {
      notify.error(requestError.normalizedMessage || 'Unable to save review changes');
    } finally {
      setSaving(false);
    }
  };

  const saveRecord = async (collection, itemId) => {
    setSaving(true);
    try {
      await updateSectorSubItem(id, collection, itemId, recordEdits[collection][itemId]);
      await load();
      notify.success(`${collection === 'events' ? 'Event' : 'Achievement'} changes saved`);
    } catch (requestError) {
      notify.error(requestError.normalizedMessage || 'Unable to save record changes');
    } finally {
      setSaving(false);
    }
  };

  const takeAction = async (action, requiresReason = false) => {
    const comment = remarks.trim();
    if (requiresReason && !comment) {
      notify.error('Enter a reason before submitting this decision.');
      return;
    }
    setSaving(true);
    try {
      await submitSectorReviewAction(id, action, comment);
      setRemarks('');
      await load();
      notify.success(action === 'VERIFY' ? 'Verified and forwarded to Admin' : 'Review action saved');
    } catch (requestError) {
      notify.error(requestError.normalizedMessage || 'Unable to update the submission status');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton variant="card" lines={6} />;
  if (error || !submission) {
    return (
      <div className="space-y-4">
        <Link to="/sector/dashboard" className="inline-flex items-center gap-2 text-sm text-tce-primary">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to dashboard
        </Link>
        <AlertBanner variant="error" title="Submission unavailable">{error || 'Submission not found.'}</AlertBanner>
      </div>
    );
  }

  const canEdit = ['UNDER_SECTOR_REVIEW', 'CHANGES_REQUESTED_BY_ADMIN'].includes(submission.submissionStatus);
  const needsStart = ['PENDING_SECTOR_VERIFICATION', 'CHANGES_REQUESTED_BY_ADMIN'].includes(submission.submissionStatus);
  const canDecide = submission.submissionStatus === 'UNDER_SECTOR_REVIEW';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/sector/dashboard" className="inline-flex items-center gap-2 text-sm font-medium text-tce-primary hover:text-tce-secondary">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to dashboard
        </Link>
        <StatusBadge status={submission.submissionStatus} />
      </div>

      {submission.adminRemarks && (
        <AlertBanner variant="warning" title="Latest Review Feedback">{submission.adminRemarks}</AlertBanner>
      )}
      <Card title={submission.title || submission.departmentUnit} subtitle={`${submission.designatedCategory} · ${submission.reportingYear}`}>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-slate-500">Submitted by</dt><dd className="font-medium">{submission.userId?.inChargeName || submission.inChargeName} · {submission.userId?.officialEmail || ''}</dd></div>
          <div><dt className="text-slate-500">Submitted</dt><dd className="font-medium">{formatDisplayDateTime(submission.submittedAt)}</dd></div>
          <div className="sm:col-span-2"><dt className="text-slate-500">Description</dt><dd className="whitespace-pre-wrap">{submission.description || '—'}</dd></div>
          <div className="sm:col-span-2"><dt className="text-slate-500">Year at a Glance</dt><dd className="whitespace-pre-wrap">{submission.yearAtAGlance || '—'}</dd></div>
        </dl>
      </Card>

      <Card title="Sector Review Content" subtitle="Edits are versioned and visible to the Admin alongside the original submission.">
        {canEdit ? (
          <div className="space-y-4">
            {EDITABLE_FIELDS.map(([key, label]) => key === 'description' || key === 'yearAtAGlance' ? (
              <FormTextarea key={key} label={label} rows={key === 'description' ? 3 : 6} value={values[key] ?? ''} onChange={(event) => setValues((prev) => ({ ...prev, [key]: event.target.value }))} />
            ) : (
              <FormInput key={key} label={label} type={key === 'reportingYear' ? 'number' : 'text'} value={values[key] ?? ''} onChange={(event) => setValues((prev) => ({ ...prev, [key]: event.target.value }))} />
            ))}
            <SecondaryButton type="button" variant="outline" leftIcon={Save} isLoading={saving} onClick={saveContent}>
              Save Review Draft
            </SecondaryButton>
          </div>
        ) : (
          <p className="text-sm text-slate-600">Start the review before editing this submission.</p>
        )}
      </Card>

      <Card title="Submitted Details & Attachments" subtitle="Original project-specific sections are retained for review.">
        <div className="grid gap-4 md:grid-cols-2">
          {Object.entries(RECORD_FIELDS).map(([collection, fields]) => (
            <section key={collection} className="space-y-3">
              <h3 className="font-semibold capitalize text-tce-primary">
                {collection} ({submission[collection]?.length || 0})
              </h3>
              {(submission[collection] || []).map((item) => {
                const itemId = item._id;
                const label = collection === 'events' ? item.title : item.achievementTitle;
                return (
                  <div key={itemId || label} className="rounded-lg border border-slate-200 p-3">
                    {canEdit && itemId ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {fields.map(({ key, label: fieldLabel, type }) => {
                          const value = recordEdits[collection]?.[itemId]?.[key] ?? '';
                          return type === 'textarea' ? (
                            <FormTextarea
                              key={key}
                              label={fieldLabel}
                              rows={3}
                              value={value}
                              onChange={(event) =>
                                setRecordEdits((previous) => ({
                                  ...previous,
                                  [collection]: {
                                    ...previous[collection],
                                    [itemId]: {
                                      ...previous[collection][itemId],
                                      [key]: event.target.value,
                                    },
                                  },
                                }))
                              }
                              className="sm:col-span-2"
                            />
                          ) : (
                            <FormInput
                              key={key}
                              label={fieldLabel}
                              type={type || 'text'}
                              value={value}
                              onChange={(event) =>
                                setRecordEdits((previous) => ({
                                  ...previous,
                                  [collection]: {
                                    ...previous[collection],
                                    [itemId]: {
                                      ...previous[collection][itemId],
                                      [key]: event.target.value,
                                    },
                                  },
                                }))
                              }
                            />
                          );
                        })}
                        <SecondaryButton
                          type="button"
                          variant="outline"
                          leftIcon={Save}
                          isLoading={saving}
                          onClick={() => saveRecord(collection, itemId)}
                          className="sm:col-span-2"
                        >
                          Save {collection === 'events' ? 'Event' : 'Achievement'} Changes
                        </SecondaryButton>
                      </div>
                    ) : (
                      <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                        {fields.map(({ key, label: fieldLabel, type }) => (
                          <div key={key} className={type === 'textarea' ? 'sm:col-span-2' : ''}>
                            <dt className="text-slate-500">{fieldLabel}</dt>
                            <dd className="whitespace-pre-wrap font-medium text-slate-800">
                              {type === 'date' && item[key]
                                ? new Date(item[key]).toLocaleDateString()
                                : item[key] || '—'}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                );
              })}
              {!(submission[collection] || []).length && (
                <p className="text-sm text-slate-500">No {collection} submitted.</p>
              )}
            </section>
          ))}
          <section className="md:col-span-2">
            <h3 className="font-semibold text-tce-primary">Files</h3>
            <div className="mt-2 flex flex-wrap gap-3">
              {submission.wordDocument && (
                <a className="text-sm font-medium text-tce-secondary underline" href={resolveApiFileUrl(submission.wordDocument.fileUrl)} target="_blank" rel="noopener noreferrer">
                  Word document: {submission.wordDocument.originalFileName}
                </a>
              )}
              {submission.statisticalFile && (
                <a className="text-sm font-medium text-tce-secondary underline" href={resolveApiFileUrl(submission.statisticalFile.fileUrl)} target="_blank" rel="noopener noreferrer">
                  Statistical file: {submission.statisticalFile.originalFileName}
                </a>
              )}
              {(submission.chartEntries || []).map((entry) => (
                <a key={entry._id || entry.chartTitle} className="text-sm font-medium text-tce-secondary underline" href={resolveApiFileUrl(entry.excelFile?.fileUrl)} target="_blank" rel="noopener noreferrer">
                  {entry.chartTitle}: {entry.excelFile?.originalFileName}
                </a>
              ))}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(submission.photographs || []).map((photo) => (
                <a key={photo._id || photo.publicId} href={resolveApiFileUrl(photo.originalFileUrl)} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-slate-200">
                  <img className="h-44 w-full object-cover" src={resolveApiFileUrl(photo.originalFileUrl)} alt={photo.caption || photo.title || 'Submitted photograph'} />
                  <span className="block p-2 text-xs text-slate-600">{photo.title || photo.originalFileName}</span>
                </a>
              ))}
            </div>
          </section>
        </div>
      </Card>

      <Card title="Review Decision" subtitle="Forward verified work to Admin, or return it to the submitter with a reason.">
        <div className="space-y-4">
          <FormTextarea label="Comments / requested changes" rows={3} value={remarks} onChange={(event) => setRemarks(event.target.value)} />
          <div className="flex flex-wrap gap-2">
            {needsStart && (
              <PrimaryButton type="button" leftIcon={Play} isLoading={saving} onClick={() => takeAction('START_REVIEW')}>
                Start / Resume Review
              </PrimaryButton>
            )}
            {canDecide && (
              <>
                <SecondaryButton type="button" variant="outline" leftIcon={Save} isLoading={saving} onClick={() => takeAction('SAVE_DRAFT')}>
                  Save Review Draft
                </SecondaryButton>
                <PrimaryButton type="button" leftIcon={CheckCircle2} isLoading={saving} onClick={() => takeAction('VERIFY')}>
                  Verify & Forward to Admin
                </PrimaryButton>
                <SecondaryButton type="button" variant="outline" leftIcon={FileEdit} isLoading={saving} onClick={() => takeAction('REQUEST_USER_CHANGES', true)}>
                  Request User Changes
                </SecondaryButton>
                <SecondaryButton type="button" variant="outline" leftIcon={XCircle} isLoading={saving} onClick={() => takeAction('REJECT', true)} className="border-rose-300 text-rose-700">
                  Reject
                </SecondaryButton>
              </>
            )}
          </div>
        </div>
      </Card>

      <Card title="Revision & Status History">
        <div className="space-y-3">
          {versions.map((version) => (
            <details key={version._id} className="rounded-lg border border-slate-200 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-tce-primary">
                {version.changeType.replace(/_/g, ' ')} · {version.actorRole} · {formatDisplayDateTime(version.createdAt)}
              </summary>
              <p className="mt-2 text-sm text-slate-600">
                {version.snapshot?.title || version.snapshot?.departmentUnit || submission.departmentUnit}
                {version.snapshot?.description ? ` — ${version.snapshot.description}` : ''}
              </p>
            </details>
          ))}
          {logs.map((log) => (
            <div key={log._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm">
              <span><StatusBadge status={log.newStatus} /> <span className="ml-2 text-slate-500">{log.actorRole || 'ADMIN'} · {formatDisplayDateTime(log.timestamp)}</span></span>
              {log.remarks && <span className="text-slate-600">{log.remarks}</span>}
            </div>
          ))}
          {!versions.length && !logs.length && <p className="text-sm text-slate-500">No history available.</p>}
        </div>
      </Card>
    </div>
  );
}
