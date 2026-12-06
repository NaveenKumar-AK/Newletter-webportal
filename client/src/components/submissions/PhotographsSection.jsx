import React, { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  UploadCloud,
  X,
  XCircle,
} from 'lucide-react';
import { Card } from '../common/Card.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { AlertBanner } from '../common/AlertBanner.jsx';
import { FormInput } from '../forms/FormInput.jsx';
import { FormTextarea } from '../forms/FormTextarea.jsx';
import { PrimaryButton } from '../ui/PrimaryButton.jsx';
import { SecondaryButton } from '../ui/SecondaryButton.jsx';
import { ProgressIndicator } from '../ui/ProgressIndicator.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';
import { ConfirmationDialog } from '../ui/ConfirmationDialog.jsx';
import { photographFormSchema } from '../../validations/submission.validation.js';
import {
  CAPTION_MAX_WORDS,
  CAPTION_MIN_WORDS,
  countWords,
} from '../../utils/wordCount.js';
import {
  inspectPhotographFile,
  removePhotographEntry,
  updatePhotographEntry,
  uploadPhotographEntry,
} from '../../services/submission.service.js';
import { resolveApiFileUrl } from '../../services/api.js';
import { formatDateForInput } from './RepeatableEntrySection.jsx';
import { notify } from '../../utils/toast.js';

const MIN_FILE_BYTES = 1 * 1024 * 1024;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png'];

function formatMB(bytes) {
  if (!bytes) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getQualityBadgeVariant(status) {
  if (status === 'PASS') return 'success';
  if (status === 'WARNING') return 'warning';
  if (status === 'FAILED') return 'error';
  return 'neutral';
}

function getQualityLabel(status) {
  if (status === 'PASS') return 'Pass';
  if (status === 'WARNING') return 'Warning';
  if (status === 'FAILED') return 'Failed';
  return 'Pending';
}

function createInitialSlots(existingEntry) {
  if (!existingEntry) return [];
  const slots = [];
  if (existingEntry.originalFileUrl) {
    slots.push({
      id: 'slot-0',
      file: null,
      previewUrl: resolveApiFileUrl(existingEntry.originalFileUrl),
      existingMeta: {
        width: existingEntry.width,
        height: existingEntry.height,
        fileSize: existingEntry.fileSize,
        dpiMetadata: existingEntry.dpiMetadata,
        qualityReport: existingEntry.qualityReport,
      },
      inspection: existingEntry.qualityReport
        ? {
            status: existingEntry.qualityReport.status || 'PASS',
            valid: true,
            checks: existingEntry.qualityReport.checks || [],
            errors: [],
            warnings: (existingEntry.qualityReport.checks || [])
              .filter((c) => c.level === 'WARNING')
              .map((c) => c.message),
            metadata: {
              width: existingEntry.width,
              height: existingEntry.height,
              fileSize: existingEntry.fileSize,
              dpiMetadata: existingEntry.dpiMetadata,
            },
          }
        : null,
      inspecting: false,
    });
  }

  const secondary = existingEntry.additionalOriginalFiles?.[0];
  if (secondary?.originalFileUrl) {
    slots.push({
      id: 'slot-1',
      file: null,
      previewUrl: resolveApiFileUrl(secondary.originalFileUrl),
      existingMeta: secondary,
      inspection: secondary.qualityReport
        ? {
            status: secondary.qualityReport.status || 'PASS',
            valid: true,
            checks: secondary.qualityReport.checks || [],
            errors: [],
            warnings: (secondary.qualityReport.checks || [])
              .filter((c) => c.level === 'WARNING')
              .map((c) => c.message),
            metadata: {
              width: secondary.width,
              height: secondary.height,
              fileSize: secondary.fileSize,
              dpiMetadata: secondary.dpiMetadata,
            },
          }
        : null,
      inspecting: false,
    });
  }

  return slots;
}

function PhotoQualitySummary({ inspection, inspecting }) {
  if (inspecting) {
    return (
      <p className="mt-2 text-xs font-medium text-tce-primary">
        Inspecting image resolution, format, and metadata...
      </p>
    );
  }
  if (!inspection) return null;

  const { status, checks = [], metadata } = inspection;

  return (
    <div className="mt-2.5 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-tce-primary">Quality Check Result</span>
        <StatusBadge variant={getQualityBadgeVariant(status)}>
          {status === 'PASS' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
          {status === 'WARNING' && <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
          {status === 'FAILED' && <XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{getQualityLabel(status)}</span>
        </StatusBadge>
      </div>

      {metadata?.width && metadata?.height && (
        <p className="text-slate-600">
          Dimensions: <strong>{metadata.width} × {metadata.height} px</strong>
          {metadata.dpiMetadata?.xDpi
            ? ` • DPI Metadata: ${metadata.dpiMetadata.xDpi} DPI`
            : ' • DPI Metadata: Missing'}
          {metadata.dpiMetadata?.printWidthInches
            ? ` • Est. 300 DPI Print: ${metadata.dpiMetadata.printWidthInches}" × ${metadata.dpiMetadata.printHeightInches}"`
            : ''}
        </p>
      )}

      <ul className="space-y-1">
        {checks.map((check, i) => (
          <li
            key={`${check.code}-${i}`}
            className={
              check.level === 'FAILED'
                ? 'font-medium text-rose-700'
                : check.level === 'WARNING'
                  ? 'text-amber-800'
                  : 'text-tce-secondary'
            }
          >
            • {check.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PhotographFormCard({
  index,
  submissionId,
  existingEntry = null,
  onSaved,
  onCancel,
  onRequestRemove,
}) {
  const isNew = !existingEntry;
  const addInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const replaceTargetIndexRef = useRef(null);

  const [slots, setSlots] = useState(() => createInitialSlots(existingEntry));
  const [removedSecondary, setRemovedSecondary] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(photographFormSchema),
    mode: 'onChange',
    defaultValues: {
      date: existingEntry ? formatDateForInput(existingEntry.date) : '',
      title: existingEntry?.title || '',
      venue: existingEntry?.venue || '',
      namesAndDesignations: existingEntry?.namesAndDesignations || '',
      significance: existingEntry?.significance || '',
      caption: existingEntry?.caption || '',
    },
  });

  const captionValue = watch('caption') || '';
  const captionWords = countWords(captionValue);
  const isCaptionValid =
    captionWords >= CAPTION_MIN_WORDS && captionWords <= CAPTION_MAX_WORDS;

  useEffect(() => {
    return () => {
      slots.forEach((slot) => {
        if (slot.file && slot.previewUrl && typeof URL?.revokeObjectURL === 'function') {
          URL.revokeObjectURL(slot.previewUrl);
        }
      });
    };
  }, [slots]);

  const inspectAndSetSlot = async (file, targetIndex) => {
    setServerError('');
    const previewUrl =
      typeof URL?.createObjectURL === 'function' ? URL.createObjectURL(file) : '';

    // Immediate client-side feedback for format & size before calling Sharp
    const preErrors = [];
    if (!ACCEPTED_TYPES.includes(file.type)) {
      preErrors.push('Only JPG, JPEG, and PNG images are accepted.');
    }
    if (file.size < MIN_FILE_BYTES || file.size > MAX_FILE_BYTES) {
      preErrors.push('Image file size must be between 1 MB and 10 MB.');
    }

    const tempId = `slot-${Date.now()}-${Math.random()}`;
    const placeholderSlot = {
      id: tempId,
      file,
      previewUrl,
      inspecting: preErrors.length === 0,
      inspection:
        preErrors.length > 0
          ? {
              status: 'FAILED',
              valid: false,
              errors: preErrors,
              warnings: [],
              checks: preErrors.map((msg, idx) => ({
                code: `CLIENT_${idx}`,
                level: 'FAILED',
                message: msg,
              })),
            }
          : null,
    };

    setSlots((prev) => {
      const next = [...prev];
      if (targetIndex !== null && targetIndex !== undefined && targetIndex < next.length) {
        next[targetIndex] = placeholderSlot;
      } else if (next.length < 2) {
        next.push(placeholderSlot);
      }
      return next;
    });

    if (preErrors.length > 0) return;

    try {
      const res = await inspectPhotographFile(file);
      const inspection = res?.data?.inspection;
      setSlots((prev) =>
        prev.map((slot) =>
          slot.id === tempId ? { ...slot, inspecting: false, inspection } : slot,
        ),
      );
    } catch (err) {
      const fallbackErrors = err.validationErrors?.length
        ? err.validationErrors.map((e) => e.message)
        : [err.normalizedMessage || 'Image failed quality inspection.'];

      setSlots((prev) =>
        prev.map((slot) =>
          slot.id === tempId
            ? {
                ...slot,
                inspecting: false,
                inspection: {
                  status: 'FAILED',
                  valid: false,
                  errors: fallbackErrors,
                  warnings: [],
                  checks: fallbackErrors.map((msg, idx) => ({
                    code: `SERVER_${idx}`,
                    level: 'FAILED',
                    message: msg,
                  })),
                },
              }
            : slot,
        ),
      );
    }
  };

  const handleAddFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const available = 2 - slots.length;
    if (incoming.length > available) {
      setServerError('Maximum two original photographs are permitted per photograph entry.');
      return;
    }

    incoming.forEach((file, idx) => {
      inspectAndSetSlot(file, slots.length + idx);
    });
  };

  const handleReplaceFile = (fileList) => {
    const file = fileList?.[0];
    if (!file) return;
    const idx = replaceTargetIndexRef.current;
    replaceTargetIndexRef.current = null;
    inspectAndSetSlot(file, idx);
  };

  const handleRemoveSlot = (slotIdx) => {
    setSlots((prev) => prev.filter((_, idx) => idx !== slotIdx));
    if (!isNew && slotIdx === 1) {
      setRemovedSecondary(true);
    }
  };

  const onSubmit = async (values) => {
    setServerError('');

    if (slots.length === 0) {
      setServerError('Please upload at least one original photograph (maximum two).');
      return;
    }

    if (slots.some((s) => s.inspecting)) {
      setServerError('Please wait for image quality inspection to complete.');
      return;
    }

    const failedSlot = slots.find((s) => s.inspection && !s.inspection.valid);
    if (failedSlot) {
      setServerError(
        failedSlot.inspection.errors?.[0] ||
          'One or more selected photographs failed mandatory quality validation.',
      );
      return;
    }

    const formData = new FormData();
    formData.append('date', values.date);
    formData.append('title', values.title);
    formData.append('venue', values.venue);
    formData.append('namesAndDesignations', values.namesAndDesignations);
    formData.append('significance', values.significance);
    formData.append('caption', values.caption);

    const newFiles = slots.filter((s) => Boolean(s.file));

    if (isNew) {
      newFiles.forEach((s) => formData.append('photos', s.file));
    } else {
      if (newFiles.length === 2) {
        newFiles.forEach((s) => formData.append('photos', s.file));
      } else if (newFiles.length === 1) {
        const changedIdx = slots.findIndex((s) => Boolean(s.file));
        formData.append('photos', newFiles[0].file);
        formData.append('replaceSlot', String(changedIdx));
      }
      if (removedSecondary && slots.length === 1) {
        formData.append('removeSecondaryPhoto', 'true');
      }
    }

    try {
      setUploadProgress(5);
      const onProgress = (evt) => {
        if (evt.total) {
          setUploadProgress(Math.min(99, Math.round((evt.loaded * 100) / evt.total)));
        }
      };

      const response = isNew
        ? await uploadPhotographEntry(submissionId, formData, onProgress)
        : await updatePhotographEntry(submissionId, existingEntry._id, formData, onProgress);

      setUploadProgress(100);
      notify.success(isNew ? 'Photograph entry uploaded & saved' : 'Photograph entry updated');
      onSaved(response?.data?.item);
    } catch (err) {
      setUploadProgress(0);
      setServerError(err.normalizedMessage || 'Failed to upload photograph entry.');
    }
  };

  return (
    <div className="rounded-xl border border-tce-primary/25 bg-slate-50/70 p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-tce-primary text-xs font-semibold text-white">
            {index + 1}
          </span>
          <h4 className="text-sm font-semibold text-tce-primary">
            Photograph Entry #{index + 1}
          </h4>
          <StatusBadge variant="warning">{isNew ? 'New Entry' : 'Editing'}</StatusBadge>
        </div>

        <SecondaryButton
          size="sm"
          variant="danger"
          leftIcon={Trash2}
          onClick={onRequestRemove}
        >
          Remove Entry
        </SecondaryButton>
      </div>

      {serverError && (
        <div className="mb-4">
          <AlertBanner variant="error" title="Photograph Validation Error">
            {serverError}
          </AlertBanner>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormInput
            label="Date"
            type="date"
            required
            error={errors.date?.message}
            {...register('date')}
          />
          <FormInput
            label="Event Title"
            required
            placeholder="e.g., Annual Convocation 2026"
            error={errors.title?.message}
            {...register('title')}
          />
          <FormInput
            label="Venue"
            required
            placeholder="e.g., TCE Main Auditorium"
            error={errors.venue?.message}
            {...register('venue')}
          />
          <FormInput
            label="Names and Designations"
            required
            placeholder="e.g., Dr. M. Palaninatharaja, Principal"
            error={errors.namesAndDesignations?.message}
            {...register('namesAndDesignations')}
          />
          <div className="sm:col-span-2">
            <FormInput
              label="Significance"
              required
              placeholder="e.g., Conferring academic excellence gold medals"
              error={errors.significance?.message}
              {...register('significance')}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">
              Caption length (20–40 words required)
            </span>
            <StatusBadge
              variant={
                captionWords === 0 ? 'neutral' : isCaptionValid ? 'success' : 'warning'
              }
            >
              {captionWords} / {CAPTION_MIN_WORDS}–{CAPTION_MAX_WORDS} words
            </StatusBadge>
          </div>
          <FormTextarea
            label="Caption"
            required
            rows={3}
            showWordCount
            minWords={CAPTION_MIN_WORDS}
            maxWords={CAPTION_MAX_WORDS}
            value={captionValue}
            placeholder="Write a 20–40 word print-ready caption describing the persons and event shown..."
            error={errors.caption?.message}
            {...register('caption')}
          />
        </div>

        {/* Original Photograph Upload Slots (1 to 2 per entry) */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h5 className="text-sm font-semibold text-tce-primary">
                Original Photographs ({slots.length} / 2)
              </h5>
              <p className="text-xs text-slate-500">
                JPG, JPEG, or PNG • 1–10 MB • Min 2000×1500 px (or 1500×2000 portrait) • 300 DPI advisory
              </p>
            </div>

            <input
              ref={addInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,image/jpeg,image/png"
              multiple
              className="sr-only"
              aria-label="Upload original photograph"
              onChange={(e) => {
                handleAddFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={replaceInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,image/jpeg,image/png"
              className="sr-only"
              aria-label="Replace photograph"
              onChange={(e) => {
                handleReplaceFile(e.target.files);
                e.target.value = '';
              }}
            />

            {slots.length < 2 && (
              <SecondaryButton
                size="sm"
                variant="teal"
                leftIcon={UploadCloud}
                onClick={() => addInputRef.current?.click()}
              >
                Add Photo
              </SecondaryButton>
            )}
          </div>

          <AlertBanner variant="info" title="Print Quality & DPI Note">
            DPI metadata alone cannot guarantee physical print quality. Always upload original
            uncompressed camera images rather than screenshots or messaging-app forwards.
          </AlertBanner>

          {slots.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <ImageIcon className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
              <p className="mt-2 text-xs text-slate-600">
                No photographs attached yet. Click <strong>Add Photo</strong> to upload 1 or 2 originals.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {slots.map((slot, slotIdx) => (
                <div
                  key={slot.id}
                  className="rounded-lg border border-slate-200 bg-tce-background/50 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-tce-primary">
                      Photo #{slotIdx + 1}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <SecondaryButton
                        size="sm"
                        variant="outline"
                        leftIcon={RefreshCw}
                        onClick={() => {
                          replaceTargetIndexRef.current = slotIdx;
                          replaceInputRef.current?.click();
                        }}
                      >
                        Replace Image
                      </SecondaryButton>
                      <SecondaryButton
                        size="sm"
                        variant="danger"
                        leftIcon={Trash2}
                        onClick={() => handleRemoveSlot(slotIdx)}
                      >
                        Remove Photo
                      </SecondaryButton>
                    </div>
                  </div>

                  {slot.previewUrl && (
                    <img
                      src={slot.previewUrl}
                      alt={slot.file?.name || `Photograph ${slotIdx + 1}`}
                      className="mt-2.5 h-40 w-full rounded-lg border border-slate-200 object-cover"
                    />
                  )}

                  {slot.file && (
                    <p className="mt-2 truncate text-xs text-slate-600">
                      {slot.file.name} ({formatMB(slot.file.size)})
                    </p>
                  )}

                  <PhotoQualitySummary
                    inspection={slot.inspection}
                    inspecting={slot.inspecting}
                  />
                </div>
              ))}
            </div>
          )}

          {isSubmitting && uploadProgress > 0 && (
            <ProgressIndicator value={uploadProgress} label="Uploading photographs" />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
          {!isNew && (
            <SecondaryButton size="sm" variant="outline" leftIcon={X} onClick={onCancel}>
              Cancel
            </SecondaryButton>
          )}
          <PrimaryButton type="submit" size="sm" leftIcon={Save} isLoading={isSubmitting}>
            Save Photograph Entry
          </PrimaryButton>
        </div>
      </form>
    </div>
  );
}

export function PhotographsSection({
  submissionId,
  photographs = [],
  onPhotographsChange,
  onDraftDirtyChange,
}) {
  const [unsavedIds, setUnsavedIds] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    onDraftDirtyChange?.(unsavedIds.length > 0 || Boolean(editingId));
  }, [unsavedIds.length, editingId, onDraftDirtyChange]);

  const handleAddEntry = () => {
    setUnsavedIds((prev) => [...prev, `new-photo-${Date.now()}-${prev.length}`]);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    if (pendingDelete.type === 'draft') {
      setUnsavedIds((prev) => prev.filter((id) => id !== pendingDelete.id));
      setPendingDelete(null);
      return;
    }

    setDeleting(true);
    try {
      await removePhotographEntry(submissionId, pendingDelete.id);
      onPhotographsChange(photographs.filter((p) => p._id !== pendingDelete.id));
      if (editingId === pendingDelete.id) setEditingId(null);
      notify.info('Photograph entry removed');
      setPendingDelete(null);
    } catch (err) {
      notify.error(err.normalizedMessage || 'Failed to remove photograph entry.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Card
      title="Section 4: Photographs & Quality Validation"
      subtitle="Upload high-resolution original photographs (maximum 2 per entry) with 20–40 word captions."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge variant={photographs.length > 0 ? 'success' : 'neutral'}>
            {photographs.length} {photographs.length === 1 ? 'Entry' : 'Entries'} Saved
          </StatusBadge>
          <PrimaryButton size="sm" leftIcon={Plus} onClick={handleAddEntry}>
            Add Photograph Entry
          </PrimaryButton>
        </div>
      }
    >
      <div className="space-y-4">
        {photographs.length === 0 && unsavedIds.length === 0 && (
          <EmptyState
            icon={Camera}
            title="No photograph entries added yet"
            description="Add original event photographs with print-ready resolution (minimum 2000 × 1500 px) and 20–40 word captions."
            action={
              <PrimaryButton size="sm" leftIcon={Plus} onClick={handleAddEntry}>
                Add Photograph Entry
              </PrimaryButton>
            }
          />
        )}

        {photographs.map((entry, idx) => {
          if (editingId === entry._id) {
            return (
              <PhotographFormCard
                key={entry._id}
                index={idx}
                submissionId={submissionId}
                existingEntry={entry}
                onSaved={(updated) => {
                  onPhotographsChange(
                    photographs.map((p) => (p._id === entry._id ? updated : p)),
                  );
                  setEditingId(null);
                }}
                onCancel={() => setEditingId(null)}
                onRequestRemove={() => setPendingDelete({ type: 'saved', id: entry._id })}
              />
            );
          }

          const totalPhotos = 1 + (entry.additionalOriginalFiles?.length || 0);
          const qualityStatus = entry.qualityReport?.status || 'PASS';

          return (
            <article
              key={entry._id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-tce-primary text-xs font-semibold text-white">
                    {idx + 1}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-semibold text-tce-primary">{entry.title}</h4>
                      <StatusBadge variant={getQualityBadgeVariant(qualityStatus)}>
                        Quality: {getQualityLabel(qualityStatus)}
                      </StatusBadge>
                      <StatusBadge variant="neutral">
                        {totalPhotos} {totalPhotos === 1 ? 'Photo' : 'Photos'}
                      </StatusBadge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {formatDateForInput(entry.date)} • {entry.venue} • {entry.namesAndDesignations}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <SecondaryButton
                    size="sm"
                    variant="outline"
                    leftIcon={Pencil}
                    onClick={() => setEditingId(entry._id)}
                  >
                    Edit Entry
                  </SecondaryButton>
                  <SecondaryButton
                    size="sm"
                    variant="danger"
                    leftIcon={Trash2}
                    onClick={() => setPendingDelete({ type: 'saved', id: entry._id })}
                  >
                    Remove Entry
                  </SecondaryButton>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <img
                    src={resolveApiFileUrl(entry.originalFileUrl)}
                    alt={entry.title}
                    className="h-36 w-full rounded object-cover"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    {entry.width} × {entry.height} px • {formatMB(entry.fileSize)}
                    {entry.dpiMetadata?.xDpi ? ` • ${entry.dpiMetadata.xDpi} DPI` : ' • DPI missing'}
                  </p>
                </div>

                {entry.additionalOriginalFiles?.[0] && (
                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2">
                    <img
                      src={resolveApiFileUrl(entry.additionalOriginalFiles[0].originalFileUrl)}
                      alt={`${entry.title} (2)`}
                      className="h-36 w-full rounded object-cover"
                    />
                    <p className="mt-1.5 text-[11px] text-slate-600">
                      {entry.additionalOriginalFiles[0].width} ×{' '}
                      {entry.additionalOriginalFiles[0].height} px •{' '}
                      {formatMB(entry.additionalOriginalFiles[0].fileSize)}
                    </p>
                  </div>
                )}
              </div>

              <p className="mt-3 text-xs leading-relaxed text-tce-text">
                <strong>Caption:</strong> {entry.caption}
              </p>

              {entry.reviewWarningNote && (
                <div className="mt-3">
                  <AlertBanner variant="info" title="Flagged for Administrator Review">
                    {entry.reviewWarningNote}
                  </AlertBanner>
                </div>
              )}
            </article>
          );
        })}

        {unsavedIds.map((tempId, offset) => (
          <PhotographFormCard
            key={tempId}
            index={photographs.length + offset}
            submissionId={submissionId}
            onSaved={(created) => {
              onPhotographsChange([...photographs, created]);
              setUnsavedIds((prev) => prev.filter((id) => id !== tempId));
            }}
            onRequestRemove={() => setPendingDelete({ type: 'draft', id: tempId })}
          />
        ))}
      </div>

      <ConfirmationDialog
        isOpen={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        variant="danger"
        isLoading={deleting}
        title="Remove Photograph Entry?"
        message="Are you sure you want to remove this photograph entry and its stored images?"
        confirmLabel="Remove Entry"
      />
    </Card>
  );
}
