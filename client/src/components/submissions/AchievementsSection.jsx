import React, { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Award,
  CheckCircle2,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { Card } from '../common/Card.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { AlertBanner } from '../common/AlertBanner.jsx';
import { FormInput } from '../forms/FormInput.jsx';
import { FormTextarea } from '../forms/FormTextarea.jsx';
import { SelectDropdown } from '../forms/SelectDropdown.jsx';
import { PrimaryButton } from '../ui/PrimaryButton.jsx';
import { SecondaryButton } from '../ui/SecondaryButton.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';
import { ConfirmationDialog } from '../ui/ConfirmationDialog.jsx';
import { formatDateForInput } from './RepeatableEntrySection.jsx';
import {
  NestedChartsPanel,
  NestedDocumentsPanel,
  NestedPhotographsPanel,
} from './NestedAttachments.jsx';
import {
  ACHIEVEMENT_CATEGORIES,
  achievementFormSchema,
} from '../../validations/submission.validation.js';
import {
  addAchievement,
  removeAchievement,
  updateAchievement,
} from '../../services/submission.service.js';
import { notify } from '../../utils/toast.js';

const EMPTY_ACHIEVEMENT = {
  achievementTitle: '',
  dateOrPeriod: '',
  description: '',
  achievementCategory: '',
  studentsParticipated: '',
  facultyParticipated: '',
  participantsBeneficiaries: '',
  organisedBy: '',
  awardingInstitution: '',
  awardRecognitionDetails: '',
  rankPosition: '',
  prizeDetails: '',
  place: '',
  keyPersons: '',
  additionalRemarks: '',
};

function toFormValues(item) {
  return {
    achievementTitle: item.achievementTitle || '',
    dateOrPeriod: item.reportingPeriod || formatDateForInput(item.date) || '',
    description: item.description || '',
    achievementCategory: item.achievementCategory || '',
    studentsParticipated: item.studentsParticipated || '',
    facultyParticipated: item.facultyParticipated || '',
    participantsBeneficiaries: item.participantsBeneficiaries || '',
    organisedBy: item.organisedBy || '',
    awardingInstitution: item.awardingInstitution || '',
    awardRecognitionDetails: item.awardRecognitionDetails || '',
    rankPosition: item.rankPosition || item.rankPrize || '',
    prizeDetails: item.prizeDetails || '',
    place: item.place || '',
    keyPersons: item.keyPersons || item.recipientName || '',
    additionalRemarks: item.additionalRemarks || '',
  };
}

function buildPayload(values) {
  const trimmedPeriod = (values.dateOrPeriod || '').trim();
  const isIsoDate = /^\d{4}-\d{2}-\d{2}$/.test(trimmedPeriod);
  return {
    ...values,
    reportingPeriod: trimmedPeriod,
    date: isIsoDate ? trimmedPeriod : null,
  };
}

function AchievementDetailsForm({
  initialValues,
  isNew,
  onSave,
  onCancel,
}) {
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(achievementFormSchema),
    defaultValues: initialValues,
  });

  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  const submitForm = async (values) => {
    setServerError('');
    try {
      await onSave(buildPayload(values));
    } catch (err) {
      setServerError(err.normalizedMessage || 'Failed to save achievement details.');
    }
  };

  return (
    <form onSubmit={handleSubmit(submitForm)} noValidate className="space-y-5">
      {serverError && (
        <AlertBanner variant="error" title="Unable to save Achievement">
          {serverError}
        </AlertBanner>
      )}

      {/* Required Fields */}
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-tce-primary">
          Required Details
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormInput
            label="Achievement / Activity Title"
            required
            placeholder="e.g., Smart India Hackathon Participation / Faculty FDP / Research Grant"
            error={errors.achievementTitle?.message}
            {...register('achievementTitle')}
          />
          <FormInput
            label="Date or Reporting Period"
            required
            placeholder="e.g., 2026-04-15 or Jan 2026 – Mar 2026"
            error={errors.dateOrPeriod?.message}
            {...register('dateOrPeriod')}
          />
          <div className="sm:col-span-2">
            <FormTextarea
              label="Description / Details"
              required
              rows={3}
              placeholder="Describe the achievement, participation, outreach, training, or departmental milestone..."
              error={errors.description?.message}
              {...register('description')}
            />
          </div>
        </div>
      </div>

      {/* Optional Fields */}
      <div className="space-y-3 border-t border-slate-200 pt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Optional Details (Leave blank if not applicable)
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SelectDropdown
            label="Achievement Category (Optional)"
            placeholder="Select category (optional)"
            options={ACHIEVEMENT_CATEGORIES}
            error={errors.achievementCategory?.message}
            {...register('achievementCategory')}
          />
          <FormInput
            label="Number of Students Participated (Optional)"
            placeholder="e.g., 45"
            error={errors.studentsParticipated?.message}
            {...register('studentsParticipated')}
          />
          <FormInput
            label="Number of Faculty Participated (Optional)"
            placeholder="e.g., 8"
            error={errors.facultyParticipated?.message}
            {...register('facultyParticipated')}
          />
          <FormInput
            label="Number of Participants / Beneficiaries (Optional)"
            placeholder="e.g., 120 Participants"
            error={errors.participantsBeneficiaries?.message}
            {...register('participantsBeneficiaries')}
          />
          <FormInput
            label="Event / Programme Organised By (Optional)"
            placeholder="e.g., Department of CSE / AICTE"
            error={errors.organisedBy?.message}
            {...register('organisedBy')}
          />
          <FormInput
            label="Awarding Institution / Organisation (Optional)"
            placeholder="e.g., Ministry of Education / IEEE"
            error={errors.awardingInstitution?.message}
            {...register('awardingInstitution')}
          />
          <FormInput
            label="Award / Recognition Details (Optional)"
            placeholder="e.g., Best Paper / Certificate of Appreciation"
            error={errors.awardRecognitionDetails?.message}
            {...register('awardRecognitionDetails')}
          />
          <FormInput
            label="Rank / Position (Optional)"
            placeholder="e.g., First Place / Finalist"
            error={errors.rankPosition?.message}
            {...register('rankPosition')}
          />
          <FormInput
            label="Prize Details (Optional)"
            placeholder="e.g., ₹50,000 Cash Prize / Trophy"
            error={errors.prizeDetails?.message}
            {...register('prizeDetails')}
          />
          <FormInput
            label="Place / Location (Optional)"
            placeholder="e.g., Madurai / New Delhi"
            error={errors.place?.message}
            {...register('place')}
          />
          <div className="sm:col-span-2">
            <FormInput
              label="Key Persons / Faculty Coordinators (Optional)"
              placeholder="e.g., Dr. S. Karthikeyan, Ms. A. Divya & Team"
              error={errors.keyPersons?.message}
              {...register('keyPersons')}
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <FormTextarea
              label="Additional Remarks (Optional)"
              rows={2}
              placeholder="Any additional notes or institutional context..."
              error={errors.additionalRemarks?.message}
              {...register('additionalRemarks')}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
        {!isNew && (
          <SecondaryButton type="button" size="sm" variant="outline" leftIcon={X} onClick={onCancel}>
            Cancel
          </SecondaryButton>
        )}
        <PrimaryButton type="submit" size="sm" leftIcon={Save} isLoading={isSubmitting}>
          Save Achievement
        </PrimaryButton>
      </div>
    </form>
  );
}

function getOptionalMetaEntries(ach) {
  const candidates = [
    ['Achievement Category', ach.achievementCategory],
    ['Number of Students Participated', ach.studentsParticipated],
    ['Number of Faculty Participated', ach.facultyParticipated],
    ['Number of Participants / Beneficiaries', ach.participantsBeneficiaries],
    ['Event / Programme Organised By', ach.organisedBy],
    ['Awarding Institution / Organisation', ach.awardingInstitution],
    ['Award / Recognition Details', ach.awardRecognitionDetails],
    ['Rank / Position', ach.rankPosition || ach.rankPrize],
    ['Prize Details', ach.prizeDetails],
    ['Place / Location', ach.place],
    ['Key Persons / Faculty Coordinators', ach.keyPersons || ach.recipientName],
    ['Additional Remarks', ach.additionalRemarks],
  ];
  return candidates.filter(([, value]) => Boolean(String(value || '').trim()));
}

function AchievementCard({
  index,
  submissionId,
  achievement,
  isNew = false,
  isEditing = false,
  onStartEdit,
  onCancelEdit,
  onSaveDetails,
  onAchievementUpdated,
  onRequestRemove,
  onPhotoDirtyChange,
}) {
  const initialValues = isNew ? achievement.values : toFormValues(achievement);
  const achievementId = isNew ? null : achievement._id;
  const photographs = achievement.photographs || [];
  const documents = achievement.documents || [];
  const charts = achievement.charts || [];

  const displayPeriod =
    achievement.reportingPeriod || formatDateForInput(achievement.date) || '—';
  const optionalEntries = isNew ? [] : getOptionalMetaEntries(achievement);

  return (
    <article
      data-testid={
        achievementId ? `achievement-card-${achievementId}` : `achievement-card-draft-${index}`
      }
      className="space-y-5 rounded-xl border border-slate-200 bg-slate-50/60 p-5 shadow-sm"
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-tce-primary text-xs font-semibold text-white">
            {index + 1}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-base font-semibold text-tce-primary">
                {isNew ? `Achievement #${index + 1}` : achievement.achievementTitle}
              </h4>
              <StatusBadge variant={isNew || isEditing ? 'warning' : 'success'}>
                {!isNew && !isEditing && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                <span>{isNew ? 'Unsaved Entry' : isEditing ? 'Editing' : 'Saved'}</span>
              </StatusBadge>
              {!isNew && achievement.achievementCategory && (
                <StatusBadge variant="info">{achievement.achievementCategory}</StatusBadge>
              )}
            </div>
            {!isNew && (
              <p className="mt-0.5 text-xs text-slate-600">
                {displayPeriod}
                {achievement.place ? ` • ${achievement.place}` : ''}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isNew && !isEditing && (
            <SecondaryButton
              type="button"
              size="sm"
              variant="outline"
              leftIcon={Pencil}
              onClick={onStartEdit}
            >
              Edit Achievement
            </SecondaryButton>
          )}
          <SecondaryButton
            type="button"
            size="sm"
            variant="danger"
            leftIcon={Trash2}
            onClick={onRequestRemove}
          >
            Remove Achievement
          </SecondaryButton>
        </div>
      </div>

      {/* A. Achievement Details */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h5 className="text-sm font-semibold text-tce-primary">A. Achievement Details</h5>
        {isNew || isEditing ? (
          <AchievementDetailsForm
            initialValues={initialValues}
            isNew={isNew}
            onSave={onSaveDetails}
            onCancel={onCancelEdit}
          />
        ) : (
          <dl className="grid gap-3 text-xs sm:grid-cols-2">
            <div>
              <dt className="font-semibold text-slate-500">Achievement / Activity Title</dt>
              <dd className="mt-0.5 text-tce-text">{achievement.achievementTitle}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-500">Date or Reporting Period</dt>
              <dd className="mt-0.5 text-tce-text">{displayPeriod}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="font-semibold text-slate-500">Description / Details</dt>
              <dd className="mt-0.5 whitespace-pre-line text-tce-text">
                {achievement.description}
              </dd>
            </div>
            {optionalEntries.map(([label, value]) => (
              <div key={label}>
                <dt className="font-semibold text-slate-500">{label}</dt>
                <dd className="mt-0.5 text-tce-text">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {/* B. Achievement Photographs */}
      <NestedPhotographsPanel
        submissionId={submissionId}
        parentType="achievements"
        parentId={achievementId}
        mode="achievement"
        heading="B. Achievement Photographs"
        photographs={photographs}
        onPhotographsChange={(nextPhotos) =>
          onAchievementUpdated({ ...achievement, photographs: nextPhotos })
        }
        onDraftDirtyChange={onPhotoDirtyChange}
      />

      {/* C. Achievement Related Documents */}
      <NestedDocumentsPanel
        submissionId={submissionId}
        parentType="achievements"
        parentId={achievementId}
        heading="C. Achievement Related Documents"
        documents={documents}
        onDocumentsChange={(nextDocs) =>
          onAchievementUpdated({ ...achievement, documents: nextDocs })
        }
      />

      {/* D. Achievement Charts and Graphs */}
      <NestedChartsPanel
        submissionId={submissionId}
        parentType="achievements"
        parentId={achievementId}
        heading="D. Achievement Charts and Graphs"
        charts={charts}
        onChartsChange={(nextCharts) =>
          onAchievementUpdated({ ...achievement, charts: nextCharts })
        }
      />
    </article>
  );
}

export function AchievementsSection({
  submissionId,
  achievements = [],
  onAchievementsChange,
  onDraftDirtyChange,
}) {
  const [unsavedDrafts, setUnsavedDrafts] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [dirtyPhotoParents, setDirtyPhotoParents] = useState({});
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const hasDirtyPhoto = Object.values(dirtyPhotoParents).some(Boolean);

  useEffect(() => {
    onDraftDirtyChange?.(unsavedDrafts.length > 0 || Boolean(editingId) || hasDirtyPhoto);
  }, [unsavedDrafts.length, editingId, hasDirtyPhoto, onDraftDirtyChange]);

  const setPhotoDirty = useCallback((id, dirty) => {
    setDirtyPhotoParents((prev) => {
      if (Boolean(prev[id]) === Boolean(dirty)) return prev;
      return { ...prev, [id]: Boolean(dirty) };
    });
  }, []);

  const handleAddCard = () => {
    setUnsavedDrafts((prev) => [
      ...prev,
      { tempId: `temp-ach-${Date.now()}-${prev.length}`, values: { ...EMPTY_ACHIEVEMENT } },
    ]);
  };

  const handleSaveNew = async (tempId, payload) => {
    const res = await addAchievement(submissionId, payload);
    const created = res?.data?.item;
    if (created) {
      onAchievementsChange([...achievements, created]);
      setUnsavedDrafts((prev) => prev.filter((d) => d.tempId !== tempId));
      notify.success('Achievement saved. You can now attach photographs, documents, and charts.');
    }
    return created;
  };

  const handleSaveEdit = async (itemId, payload) => {
    const res = await updateAchievement(submissionId, itemId, payload);
    const updated = res?.data?.item;
    if (updated) {
      onAchievementsChange(
        achievements.map((item) => (item._id === itemId ? updated : item)),
      );
      setEditingId(null);
      notify.success('Achievement updated');
    }
    return updated;
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    if (pendingDelete.type === 'draft') {
      setUnsavedDrafts((prev) => prev.filter((d) => d.tempId !== pendingDelete.id));
      setPendingDelete(null);
      return;
    }

    setDeleting(true);
    try {
      await removeAchievement(submissionId, pendingDelete.id);
      onAchievementsChange(achievements.filter((item) => item._id !== pendingDelete.id));
      if (editingId === pendingDelete.id) setEditingId(null);
      setDirtyPhotoParents((prev) => {
        const next = { ...prev };
        delete next[pendingDelete.id];
        return next;
      });
      notify.info('Achievement and its associated attachments removed');
      setPendingDelete(null);
    } catch (err) {
      notify.error(err.normalizedMessage || 'Failed to remove achievement.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Card
      title="Session 3: Achievements and Related Content"
      subtitle="Record departmental activities, participation, institutional developments, faculty and student accomplishments, along with related photographs, documents, and optional charts."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge variant={achievements.length > 0 ? 'success' : 'neutral'}>
            {achievements.length}{' '}
            {achievements.length === 1 ? 'Achievement' : 'Achievements'} Added
          </StatusBadge>
          <PrimaryButton type="button" size="sm" leftIcon={Plus} onClick={handleAddCard}>
            Add Achievement
          </PrimaryButton>
        </div>
      }
    >
      <div className="space-y-5">
        {achievements.length === 0 && unsavedDrafts.length === 0 && (
          <EmptyState
            icon={Award}
            title="No achievements added yet"
            description='Click "Add Achievement" to record individual, group, or institutional achievements, participation, or departmental activities.'
            action={
              <PrimaryButton type="button" size="sm" leftIcon={Plus} onClick={handleAddCard}>
                Add Achievement
              </PrimaryButton>
            }
          />
        )}

        {achievements.map((ach, idx) => (
          <AchievementCard
            key={ach._id}
            index={idx}
            submissionId={submissionId}
            achievement={ach}
            isNew={false}
            isEditing={editingId === ach._id}
            onStartEdit={() => setEditingId(ach._id)}
            onCancelEdit={() => setEditingId(null)}
            onSaveDetails={(payload) => handleSaveEdit(ach._id, payload)}
            onAchievementUpdated={(updatedAch) =>
              onAchievementsChange(
                achievements.map((item) => (item._id === ach._id ? updatedAch : item)),
              )
            }
            onRequestRemove={() => setPendingDelete({ type: 'saved', id: ach._id })}
            onPhotoDirtyChange={(dirty) => setPhotoDirty(ach._id, dirty)}
          />
        ))}

        {unsavedDrafts.map((draft, offset) => (
          <AchievementCard
            key={draft.tempId}
            index={achievements.length + offset}
            submissionId={submissionId}
            achievement={draft}
            isNew={true}
            isEditing={true}
            onSaveDetails={(payload) => handleSaveNew(draft.tempId, payload)}
            onAchievementUpdated={() => {}}
            onRequestRemove={() => setPendingDelete({ type: 'draft', id: draft.tempId })}
          />
        ))}
      </div>

      <ConfirmationDialog
        isOpen={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        variant="danger"
        isLoading={deleting}
        title="Remove Achievement?"
        message="Are you sure you want to remove this achievement and all of its associated photographs, documents, and charts? This action cannot be undone."
        confirmLabel="Remove Achievement"
      />
    </Card>
  );
}
