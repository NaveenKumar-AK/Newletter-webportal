import React, { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  BarChart3,
  Camera,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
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
import { StatusBadge } from '../common/StatusBadge.jsx';
import { AlertBanner } from '../common/AlertBanner.jsx';
import { FormInput } from '../forms/FormInput.jsx';
import { FormTextarea } from '../forms/FormTextarea.jsx';
import { SelectDropdown } from '../forms/SelectDropdown.jsx';
import { PrimaryButton } from '../ui/PrimaryButton.jsx';
import { SecondaryButton } from '../ui/SecondaryButton.jsx';
import { ProgressIndicator } from '../ui/ProgressIndicator.jsx';
import { ConfirmationDialog } from '../ui/ConfirmationDialog.jsx';
import {
  ACHIEVEMENT_CHART_TOPICS,
  CHART_TYPE_OPTIONS,
  chartEntryFormSchema,
  eventPhotographFormSchema,
  photographFormSchema,
} from '../../validations/submission.validation.js';
import {
  CAPTION_MAX_WORDS,
  CAPTION_MIN_WORDS,
  countWords,
} from '../../utils/wordCount.js';
import {
  addNestedChart,
  fetchDocumentDownloadInfo,
  inspectPhotographFile,
  removeNestedChart,
  removeNestedDocument,
  removeNestedPhotograph,
  updateNestedPhotograph,
  uploadNestedDocument,
  uploadNestedPhotograph,
} from '../../services/submission.service.js';
import { resolveApiFileUrl } from '../../services/api.js';
import { notify } from '../../utils/toast.js';

const MIN_IMAGE_BYTES = 1 * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png'];

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const EXCEL_MIMES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
];
const PDF_MIME = 'application/pdf';
const MAX_DOCX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_EXCEL_BYTES = 15 * 1024 * 1024;

function formatDateInput(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function formatMB(bytes) {
  if (!bytes) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatKB(bytes) {
  if (!bytes) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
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

function NestedPhotographFormCard({
  index,
  submissionId,
  parentType,
  parentId,
  mode, // 'event' | 'achievement'
  existingEntry = null,
  onSaved,
  onCancel,
  onRequestRemove,
}) {
  const isNew = !existingEntry;
  const isAchievement = mode === 'achievement';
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
    resolver: zodResolver(isAchievement ? photographFormSchema : eventPhotographFormSchema),
    mode: 'onChange',
    defaultValues: isAchievement
      ? {
          date: existingEntry ? formatDateInput(existingEntry.date) : '',
          title: existingEntry?.title || '',
          venue: existingEntry?.venue || '',
          namesAndDesignations: existingEntry?.namesAndDesignations || '',
          significance: existingEntry?.significance || '',
          caption: existingEntry?.caption || '',
        }
      : {
          title: existingEntry?.title || '',
        },
  });

  const captionValue = isAchievement ? watch('caption') || '' : '';
  const captionWords = isAchievement ? countWords(captionValue) : 0;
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

    const preErrors = [];
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      preErrors.push('Only JPG, JPEG, and PNG images are accepted.');
    }
    if (file.size < MIN_IMAGE_BYTES || file.size > MAX_IMAGE_BYTES) {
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
    formData.append('title', values.title);
    if (isAchievement) {
      formData.append('date', values.date);
      formData.append('venue', values.venue);
      formData.append('namesAndDesignations', values.namesAndDesignations);
      formData.append('significance', values.significance);
      formData.append('caption', values.caption);
    }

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
        ? await uploadNestedPhotograph(parentType, submissionId, parentId, formData, onProgress)
        : await updateNestedPhotograph(
            parentType,
            submissionId,
            parentId,
            existingEntry._id,
            formData,
            onProgress,
          );

      setUploadProgress(100);
      notify.success(isNew ? 'Photograph uploaded & saved' : 'Photograph updated');
      onSaved(response?.data?.item);
    } catch (err) {
      setUploadProgress(0);
      setServerError(err.normalizedMessage || 'Failed to upload photograph entry.');
    }
  };

  return (
    <div className="rounded-lg border border-tce-primary/20 bg-slate-50/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-tce-primary">
            Photograph Entry #{index + 1}
          </span>
          <StatusBadge variant="warning">{isNew ? 'Unsaved Photo' : 'Editing'}</StatusBadge>
        </div>
        <SecondaryButton
          type="button"
          size="sm"
          variant="danger"
          leftIcon={Trash2}
          onClick={onRequestRemove}
        >
          Remove Entry
        </SecondaryButton>
      </div>

      {serverError && (
        <div className="mb-3">
          <AlertBanner variant="error" title="Photograph Validation Error">
            {serverError}
          </AlertBanner>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {isAchievement ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormInput
                label="Photograph Date"
                type="date"
                required
                error={errors.date?.message}
                {...register('date')}
              />
              <FormInput
                label="Photograph Title"
                required
                placeholder="e.g., Award Felicitation Ceremony"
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
                  placeholder="e.g., Conferring national innovation medal"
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
                placeholder="Write a 20–40 word print-ready caption describing the persons and achievement shown..."
                error={errors.caption?.message}
                {...register('caption')}
              />
            </div>
          </>
        ) : (
          <FormInput
            label="Photograph Title"
            required
            placeholder="e.g., Inaugural Lamp Lighting Ceremony"
            error={errors.title?.message}
            {...register('title')}
          />
        )}

        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h6 className="text-xs font-semibold text-tce-primary">
                Original Photograph Upload ({slots.length} / 2)
              </h6>
              <p className="text-[11px] text-slate-500">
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
                type="button"
                size="sm"
                variant="teal"
                leftIcon={UploadCloud}
                onClick={() => addInputRef.current?.click()}
              >
                Add Photo
              </SecondaryButton>
            )}
          </div>

          {slots.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
              <ImageIcon className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
              <p className="mt-1.5 text-xs text-slate-600">
                No photographs attached yet. Click <strong>Add Photo</strong> to upload original images.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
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
                        type="button"
                        size="sm"
                        variant="outline"
                        leftIcon={RefreshCw}
                        onClick={() => {
                          replaceTargetIndexRef.current = slotIdx;
                          replaceInputRef.current?.click();
                        }}
                      >
                        Replace
                      </SecondaryButton>
                      <SecondaryButton
                        type="button"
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
                      className="mt-2 h-36 w-full rounded-lg border border-slate-200 object-cover"
                    />
                  )}

                  {slot.file && (
                    <p className="mt-1.5 truncate text-xs text-slate-600">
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

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-2">
          <SecondaryButton type="button" size="sm" variant="outline" leftIcon={X} onClick={onCancel}>
            Cancel
          </SecondaryButton>
          <PrimaryButton type="submit" size="sm" leftIcon={Save} isLoading={isSubmitting}>
            Save Photograph
          </PrimaryButton>
        </div>
      </form>
    </div>
  );
}

export function NestedPhotographsPanel({
  submissionId,
  parentType, // 'events' | 'achievements'
  parentId,
  mode, // 'event' | 'achievement'
  heading,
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

  const handleAdd = () => {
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
      await removeNestedPhotograph(parentType, submissionId, parentId, pendingDelete.id);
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
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Camera className="h-4 w-4 text-tce-primary" aria-hidden="true" />
          <h5 className="text-sm font-semibold text-tce-primary">{heading}</h5>
          <StatusBadge variant={photographs.length > 0 ? 'success' : 'neutral'}>
            {photographs.length} {photographs.length === 1 ? 'Photo Entry' : 'Photo Entries'}
          </StatusBadge>
        </div>

        {parentId ? (
          <SecondaryButton
            type="button"
            size="sm"
            variant="teal"
            leftIcon={Plus}
            onClick={handleAdd}
          >
            Add Photo
          </SecondaryButton>
        ) : (
          <StatusBadge variant="neutral">Save details above first</StatusBadge>
        )}
      </div>

      {!parentId && (
        <p className="text-xs text-slate-500">
          Save {mode === 'event' ? 'Event Details' : 'Achievement Details'} above first to attach photographs to this entry.
        </p>
      )}

      {parentId && photographs.length === 0 && unsavedIds.length === 0 && (
        <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
          No photographs attached to this {mode === 'event' ? 'event' : 'achievement'} yet. Click{' '}
          <strong>Add Photo</strong> to upload original print-quality images (1–10 MB, min 2000×1500 px).
        </p>
      )}

      {photographs.map((entry, idx) => {
        if (editingId === entry._id) {
          return (
            <NestedPhotographFormCard
              key={entry._id}
              index={idx}
              submissionId={submissionId}
              parentType={parentType}
              parentId={parentId}
              mode={mode}
              existingEntry={entry}
              onSaved={(updated) => {
                onPhotographsChange(photographs.map((p) => (p._id === entry._id ? updated : p)));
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
          <div
            key={entry._id}
            className="rounded-lg border border-slate-200 bg-tce-background/50 p-3.5 text-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-tce-primary">{entry.title}</span>
                  <StatusBadge variant={getQualityBadgeVariant(qualityStatus)}>
                    Quality: {getQualityLabel(qualityStatus)}
                  </StatusBadge>
                  <StatusBadge variant="neutral">
                    {totalPhotos} {totalPhotos === 1 ? 'Photo' : 'Photos'}
                  </StatusBadge>
                </div>
                {mode === 'achievement' && (
                  <p className="mt-1 text-slate-600">
                    {formatDateInput(entry.date)} • {entry.venue} • {entry.namesAndDesignations}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <SecondaryButton
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={Pencil}
                  onClick={() => setEditingId(entry._id)}
                >
                  Edit
                </SecondaryButton>
                <SecondaryButton
                  type="button"
                  size="sm"
                  variant="danger"
                  leftIcon={Trash2}
                  onClick={() => setPendingDelete({ type: 'saved', id: entry._id })}
                >
                  Remove Photo
                </SecondaryButton>
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {[
                {
                  label: 'Original Photo #1',
                  url: resolveApiFileUrl(entry.originalFileUrl),
                  width: entry.width,
                  height: entry.height,
                  fileSize: entry.fileSize,
                },
                ...(entry.additionalOriginalFiles || []).map((f, i) => ({
                  label: `Original Photo #${i + 2}`,
                  url: resolveApiFileUrl(f.originalFileUrl),
                  width: f.width,
                  height: f.height,
                  fileSize: f.fileSize,
                })),
              ].map((img) => (
                <div
                  key={img.label}
                  className="overflow-hidden rounded-lg border border-slate-200 bg-white p-2"
                >
                  {img.url && (
                    <img
                      src={img.url}
                      alt={entry.title}
                      className="h-32 w-full rounded object-cover"
                    />
                  )}
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    {img.label}: {img.width} × {img.height} px • {formatMB(img.fileSize)}
                  </p>
                </div>
              ))}
            </div>

            {mode === 'achievement' && entry.caption && (
              <p className="mt-2.5 text-slate-700">
                <strong>Caption:</strong> {entry.caption}
              </p>
            )}
            {entry.reviewWarningNote && (
              <p className="mt-1.5 text-amber-800">{entry.reviewWarningNote}</p>
            )}
          </div>
        );
      })}

      {unsavedIds.map((tempId, offset) => (
        <NestedPhotographFormCard
          key={tempId}
          index={photographs.length + offset}
          submissionId={submissionId}
          parentType={parentType}
          parentId={parentId}
          mode={mode}
          onSaved={(created) => {
            onPhotographsChange([...photographs, created]);
            setUnsavedIds((prev) => prev.filter((id) => id !== tempId));
          }}
          onCancel={() => setUnsavedIds((prev) => prev.filter((id) => id !== tempId))}
          onRequestRemove={() => setPendingDelete({ type: 'draft', id: tempId })}
        />
      ))}

      <ConfirmationDialog
        isOpen={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        variant="danger"
        isLoading={deleting}
        title="Remove Photograph Entry?"
        message="Are you sure you want to remove this photograph entry and its stored images?"
        confirmLabel="Remove Photo"
      />
    </section>
  );
}

export function NestedDocumentsPanel({
  submissionId,
  parentType, // 'events' | 'achievements'
  parentId,
  heading,
  documents = [],
  onDocumentsChange,
}) {
  const inputRef = useRef(null);
  const [docTitle, setDocTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  const handleUpload = async (file) => {
    if (!file || !parentId) return;
    setError('');
    const lower = file.name.toLowerCase();
    const isDocx = lower.endsWith('.docx');
    const isExcel = lower.endsWith('.xlsx') || lower.endsWith('.xls');
    const isPdf = lower.endsWith('.pdf');

    if (!isDocx && !isExcel && !isPdf) {
      setError('Accepted formats: .docx, .xlsx, .xls, or .pdf.');
      return;
    }
    if (isDocx && file.type && file.type !== DOCX_MIME) {
      setError('Invalid MIME type for .docx Word document.');
      return;
    }
    if (isExcel && file.type && !EXCEL_MIMES.includes(file.type)) {
      setError('Invalid MIME type for Excel spreadsheet.');
      return;
    }
    if (isPdf && file.type && file.type !== PDF_MIME) {
      setError('Invalid MIME type for PDF document.');
      return;
    }
    const maxBytes = isExcel ? MAX_EXCEL_BYTES : MAX_DOCX_PDF_BYTES;
    if (file.size === 0 || file.size > maxBytes) {
      setError(`Document size must be under ${isExcel ? '15 MB' : '10 MB'}.`);
      return;
    }

    setUploading(true);
    setProgress(10);
    try {
      const res = await uploadNestedDocument(
        parentType,
        submissionId,
        parentId,
        file,
        docTitle.trim(),
        (evt) => {
          if (evt.total) {
            setProgress(Math.min(99, Math.round((evt.loaded * 100) / evt.total)));
          }
        },
      );
      setProgress(100);
      const created = res?.data?.document;
      if (created) {
        onDocumentsChange([...documents, created]);
      }
      setDocTitle('');
      notify.success('Related document uploaded');
    } catch (err) {
      setProgress(0);
      setError(err.normalizedMessage || 'Failed to upload document.');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc) => {
    try {
      const res = await fetchDocumentDownloadInfo(submissionId, 'document', doc._id, {
        parentType,
        parentId,
      });
      const url = resolveApiFileUrl(res?.data?.download?.fileUrl);
      if (url && typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      notify.error(err.normalizedMessage || 'Unable to retrieve document download link.');
    }
  };

  const handleRemove = async (docId) => {
    try {
      await removeNestedDocument(parentType, submissionId, parentId, docId);
      onDocumentsChange(documents.filter((d) => d._id !== docId));
      notify.info('Document removed');
    } catch (err) {
      notify.error(err.normalizedMessage || 'Failed to remove document.');
    }
  };

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-tce-primary" aria-hidden="true" />
          <h5 className="text-sm font-semibold text-tce-primary">{heading}</h5>
          <StatusBadge variant={documents.length > 0 ? 'success' : 'neutral'}>
            {documents.length} {documents.length === 1 ? 'Document' : 'Documents'}
          </StatusBadge>
        </div>
        <StatusBadge variant="neutral">Optional</StatusBadge>
      </div>

      {!parentId ? (
        <p className="text-xs text-slate-500">
          Save details above first to attach documents (.docx, .xlsx, .xls, .pdf) to this entry.
        </p>
      ) : (
        <>
          <input
            ref={inputRef}
            type="file"
            accept=".docx,.xlsx,.xls,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/pdf"
            aria-label={`Upload ${heading}`}
            className="sr-only"
            onChange={(e) => {
              handleUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[200px] flex-1">
              <FormInput
                label="Document Label (Optional)"
                placeholder="e.g., Event Report / Attendance Sheet / Certificate"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
              />
            </div>
            <SecondaryButton
              type="button"
              size="sm"
              variant="outline"
              leftIcon={UploadCloud}
              isLoading={uploading}
              onClick={() => inputRef.current?.click()}
            >
              Upload Document (.docx, .xlsx, .xls, .pdf)
            </SecondaryButton>
          </div>

          {error && (
            <AlertBanner variant="error" title="Document Validation Error">
              {error}
            </AlertBanner>
          )}

          {uploading && (
            <ProgressIndicator value={progress} label="Uploading document" />
          )}

          {documents.length > 0 && (
            <ul className="space-y-2">
              {documents.map((doc) => (
                <li
                  key={doc._id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-tce-background/50 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-tce-primary">
                      {doc.title && doc.title !== doc.originalFileName
                        ? `${doc.title} (${doc.originalFileName})`
                        : doc.originalFileName}
                    </p>
                    <p className="text-slate-600">
                      {formatKB(doc.fileSize)}
                      {doc.pageCount ? ` • ${doc.pageCount} page(s)` : ''}
                      {doc.isA4Size === true ? ' • A4 layout' : ''}
                    </p>
                    {doc.warnings?.length > 0 && (
                      <p className="mt-1 text-amber-800">{doc.warnings.join(' ')}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <SecondaryButton
                      type="button"
                      size="sm"
                      variant="outline"
                      leftIcon={Download}
                      onClick={() => handleDownload(doc)}
                    >
                      Download
                    </SecondaryButton>
                    <SecondaryButton
                      type="button"
                      size="sm"
                      variant="danger"
                      leftIcon={Trash2}
                      onClick={() => handleRemove(doc._id)}
                    >
                      Remove
                    </SecondaryButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

export function NestedChartsPanel({
  submissionId,
  parentType, // 'events' | 'achievements'
  parentId,
  heading,
  charts = [],
  onChartsChange,
}) {
  const fileInputRef = useRef(null);
  const [excelFile, setExcelFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [formError, setFormError] = useState('');
  const [progress, setProgress] = useState(0);

  const chartForm = useForm({
    resolver: zodResolver(chartEntryFormSchema),
    defaultValues: {
      chartType: 'Bar Chart',
      chartCategory: '',
      chartTitle: '',
      reportingPeriod: '',
      verifiedSource: '',
      oneLineTakeaway: '',
    },
  });

  const handleFileSelect = (file) => {
    setFileError('');
    if (!file) {
      setExcelFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      setFileError('Chart source data must be an editable Excel (.xlsx or .xls) file.');
      setExcelFile(null);
      return;
    }
    if (file.type && !EXCEL_MIMES.includes(file.type)) {
      setFileError('Invalid Excel MIME type.');
      setExcelFile(null);
      return;
    }
    if (file.size === 0 || file.size > MAX_EXCEL_BYTES) {
      setFileError('Excel file cannot exceed 15 MB.');
      setExcelFile(null);
      return;
    }
    setExcelFile(file);
  };

  const handleAdd = async (values) => {
    setFormError('');
    setFileError('');
    if (!values.chartTitle?.trim() && !values.chartCategory?.trim() && !excelFile) {
      setFormError('Enter a chart title or select an Excel source file to add a chart.');
      return;
    }

    const formData = new FormData();
    Object.entries(values).forEach(([k, v]) => formData.append(k, v ?? ''));
    if (excelFile) {
      formData.append('file', excelFile);
    }

    setProgress(10);
    try {
      const res = await addNestedChart(
        parentType,
        submissionId,
        parentId,
        formData,
        (evt) => {
          if (evt.total) {
            setProgress(Math.min(99, Math.round((evt.loaded * 100) / evt.total)));
          }
        },
      );
      setProgress(100);
      const created = res?.data?.chart;
      if (created) {
        onChartsChange([...charts, created]);
      }
      setExcelFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      chartForm.reset({
        chartType: 'Bar Chart',
        chartCategory: '',
        chartTitle: '',
        reportingPeriod: '',
        verifiedSource: '',
        oneLineTakeaway: '',
      });
      notify.success('Chart entry saved');
    } catch (err) {
      setProgress(0);
      setFormError(err.normalizedMessage || 'Failed to save chart entry.');
    }
  };

  const handleDownloadExcel = async (chart) => {
    try {
      const res = await fetchDocumentDownloadInfo(submissionId, 'chart', chart._id, {
        parentType,
        parentId,
      });
      const url = resolveApiFileUrl(res?.data?.download?.fileUrl);
      if (url && typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      notify.error(err.normalizedMessage || 'Unable to retrieve chart Excel file.');
    }
  };

  const handleRemove = async (chartId) => {
    try {
      await removeNestedChart(parentType, submissionId, parentId, chartId);
      onChartsChange(charts.filter((c) => c._id !== chartId));
      notify.info('Chart entry removed');
    } catch (err) {
      notify.error(err.normalizedMessage || 'Failed to remove chart entry.');
    }
  };

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-tce-primary" aria-hidden="true" />
          <h5 className="text-sm font-semibold text-tce-primary">{heading}</h5>
          <StatusBadge variant={charts.length > 0 ? 'success' : 'neutral'}>
            {charts.length} {charts.length === 1 ? 'Chart' : 'Charts'}
          </StatusBadge>
        </div>
        <StatusBadge variant="neutral">Optional</StatusBadge>
      </div>

      {!parentId ? (
        <p className="text-xs text-slate-500">
          Save details above first if you wish to add optional charts or graphs to this entry.
        </p>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            Charts and graphs are optional supporting materials and will not block submission if omitted.
          </p>

          {parentType === 'achievements' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-600">Topics:</span>
              {ACHIEVEMENT_CHART_TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => {
                    chartForm.setValue('chartCategory', topic);
                    if (!chartForm.getValues('chartTitle')) {
                      chartForm.setValue('chartTitle', topic);
                    }
                  }}
                  className="rounded-full border border-slate-200 bg-tce-background px-2.5 py-0.5 text-[11px] font-medium text-tce-primary hover:border-tce-secondary hover:text-tce-secondary"
                >
                  {topic}
                </button>
              ))}
            </div>
          )}

          {formError && (
            <AlertBanner variant="error" title="Chart Error">
              {formError}
            </AlertBanner>
          )}

          <form onSubmit={chartForm.handleSubmit(handleAdd)} noValidate className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectDropdown
                label="Chart Type"
                placeholder=""
                options={CHART_TYPE_OPTIONS}
                error={chartForm.formState.errors.chartType?.message}
                {...chartForm.register('chartType')}
              />
              <FormInput
                label="Chart Title (Optional)"
                placeholder="e.g., Participation Breakdown 2026"
                error={chartForm.formState.errors.chartTitle?.message}
                {...chartForm.register('chartTitle')}
              />
              <FormInput
                label="Reporting Period (Optional)"
                placeholder="e.g., Jan 2026 – Dec 2026"
                error={chartForm.formState.errors.reportingPeriod?.message}
                {...chartForm.register('reportingPeriod')}
              />
              <FormInput
                label="Verified Source (Optional)"
                placeholder="e.g., Department IQAC Register"
                error={chartForm.formState.errors.verifiedSource?.message}
                {...chartForm.register('verifiedSource')}
              />
            </div>

            <FormInput
              label="Key Takeaway (Optional)"
              placeholder="e.g., Participation grew 25% compared to previous year."
              error={chartForm.formState.errors.oneLineTakeaway?.message}
              {...chartForm.register('oneLineTakeaway')}
            />

            <div className="rounded-lg border border-slate-200 bg-tce-background/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-tce-primary">
                    Source Data (.xlsx / .xls) — Optional
                  </p>
                  <p className="text-xs text-slate-600">
                    {excelFile
                      ? `${excelFile.name} (${formatKB(excelFile.size)})`
                      : 'No Excel file selected'}
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  aria-label={`Upload ${heading} Excel File`}
                  className="sr-only"
                  onChange={(e) => handleFileSelect(e.target.files?.[0])}
                />
                <SecondaryButton
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={FileSpreadsheet}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Select Excel File
                </SecondaryButton>
              </div>
              {fileError && (
                <p role="alert" className="mt-1.5 text-xs text-rose-600">
                  {fileError}
                </p>
              )}
              {chartForm.formState.isSubmitting && progress > 0 && (
                <div className="mt-2">
                  <ProgressIndicator value={progress} label="Uploading chart data" />
                </div>
              )}
            </div>

            <SecondaryButton
              type="submit"
              size="sm"
              variant="teal"
              leftIcon={Plus}
              isLoading={chartForm.formState.isSubmitting}
            >
              Add Chart
            </SecondaryButton>
          </form>

          {charts.length > 0 && (
            <div className="space-y-2 pt-1">
              {charts.map((chart, idx) => (
                <div
                  key={chart._id || idx}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 bg-tce-background/50 p-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge variant="info">{chart.chartType || 'Bar Chart'}</StatusBadge>
                      <span className="font-semibold text-tce-primary">
                        {chart.chartTitle || chart.chartCategory || 'Chart Entry'}
                      </span>
                    </div>
                    {(chart.reportingPeriod || chart.verifiedSource) && (
                      <p className="text-slate-600">
                        {chart.reportingPeriod ? `Period: ${chart.reportingPeriod}` : ''}
                        {chart.reportingPeriod && chart.verifiedSource ? ' • ' : ''}
                        {chart.verifiedSource ? `Source: ${chart.verifiedSource}` : ''}
                      </p>
                    )}
                    {chart.oneLineTakeaway && (
                      <p className="text-tce-text">{chart.oneLineTakeaway}</p>
                    )}
                    {chart.excelFile?.originalFileName && (
                      <p className="text-slate-500">
                        Excel Source: <strong>{chart.excelFile.originalFileName}</strong> (
                        {formatKB(chart.excelFile.fileSize)})
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {chart.excelFile?.fileUrl && (
                      <SecondaryButton
                        type="button"
                        size="sm"
                        variant="outline"
                        leftIcon={Download}
                        onClick={() => handleDownloadExcel(chart)}
                      >
                        Download Excel
                      </SecondaryButton>
                    )}
                    <SecondaryButton
                      type="button"
                      size="sm"
                      variant="danger"
                      leftIcon={Trash2}
                      onClick={() => handleRemove(chart._id)}
                    >
                      Remove
                    </SecondaryButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
