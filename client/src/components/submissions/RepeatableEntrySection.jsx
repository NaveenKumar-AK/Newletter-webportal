import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { Card } from '../common/Card.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { AlertBanner } from '../common/AlertBanner.jsx';
import { FormInput } from '../forms/FormInput.jsx';
import { FormTextarea } from '../forms/FormTextarea.jsx';
import { PrimaryButton } from '../ui/PrimaryButton.jsx';
import { SecondaryButton } from '../ui/SecondaryButton.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';
import { ConfirmationDialog } from '../ui/ConfirmationDialog.jsx';
import { notify } from '../../utils/toast.js';

export function formatDateForInput(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function EntryFormCard({
  index,
  singularLabel,
  fields,
  schema,
  initialValues,
  isNew,
  onSave,
  onCancel,
  onRequestRemove,
}) {
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: initialValues,
  });

  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  const submitForm = async (values) => {
    setServerError('');
    try {
      await onSave(values);
    } catch (err) {
      setServerError(err.normalizedMessage || `Failed to save ${singularLabel.toLowerCase()}.`);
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
            {singularLabel} #{index + 1}
          </h4>
          <StatusBadge variant="warning">{isNew ? 'Unsaved Entry' : 'Editing'}</StatusBadge>
        </div>

        <SecondaryButton
          size="sm"
          variant="danger"
          leftIcon={Trash2}
          onClick={onRequestRemove}
        >
          Remove {singularLabel}
        </SecondaryButton>
      </div>

      {serverError && (
        <div className="mb-4">
          <AlertBanner variant="error" title={`Unable to save ${singularLabel}`}>
            {serverError}
          </AlertBanner>
        </div>
      )}

      <form onSubmit={handleSubmit(submitForm)} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((field) => {
            const commonProps = {
              label: field.label,
              required: true,
              placeholder: field.placeholder,
              error: errors[field.name]?.message,
              ...register(field.name),
            };

            if (field.type === 'textarea') {
              return (
                <div key={field.name} className="sm:col-span-2">
                  <FormTextarea rows={3} {...commonProps} />
                </div>
              );
            }

            return (
              <div key={field.name} className={field.fullWidth ? 'sm:col-span-2' : ''}>
                <FormInput type={field.type || 'text'} {...commonProps} />
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
          {!isNew && (
            <SecondaryButton size="sm" variant="outline" leftIcon={X} onClick={onCancel}>
              Cancel
            </SecondaryButton>
          )}
          <PrimaryButton type="submit" size="sm" leftIcon={Save} isLoading={isSubmitting}>
            Save {singularLabel}
          </PrimaryButton>
        </div>
      </form>
    </div>
  );
}

/**
 * Reusable dynamic numbered card list for Events and Achievements sections.
 */
export function RepeatableEntrySection({
  title,
  subtitle,
  singularLabel,
  pluralLabel,
  icon: Icon,
  items = [],
  fields = [],
  schema,
  emptyDefaults,
  getTitle,
  getSubtitle,
  getMetaRows,
  onAdd,
  onUpdate,
  onRemove,
  onDraftDirtyChange,
}) {
  const [unsavedDrafts, setUnsavedDrafts] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null); // { type: 'saved' | 'draft', id }
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    onDraftDirtyChange?.(unsavedDrafts.length > 0 || Boolean(editingId));
  }, [unsavedDrafts.length, editingId, onDraftDirtyChange]);

  const handleAddCard = () => {
    setUnsavedDrafts((prev) => [
      ...prev,
      { tempId: `temp-${Date.now()}-${prev.length}`, values: { ...emptyDefaults } },
    ]);
  };

  const handleSaveNew = async (tempId, values) => {
    const saved = await onAdd(values);
    setUnsavedDrafts((prev) => prev.filter((d) => d.tempId !== tempId));
    notify.success(`${singularLabel} saved`);
    return saved;
  };

  const handleSaveEdit = async (itemId, values) => {
    const updated = await onUpdate(itemId, values);
    setEditingId(null);
    notify.success(`${singularLabel} updated`);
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
      await onRemove(pendingDelete.id);
      if (editingId === pendingDelete.id) {
        setEditingId(null);
      }
      notify.info(`${singularLabel} removed`);
      setPendingDelete(null);
    } catch (err) {
      notify.error(err.normalizedMessage || `Failed to remove ${singularLabel.toLowerCase()}.`);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Card
      title={title}
      subtitle={subtitle}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge variant={items.length > 0 ? 'success' : 'neutral'}>
            {items.length} {items.length === 1 ? singularLabel : pluralLabel} Added
          </StatusBadge>
          <PrimaryButton size="sm" leftIcon={Plus} onClick={handleAddCard}>
            Add {singularLabel}
          </PrimaryButton>
        </div>
      }
    >
      <div className="space-y-4">
        {items.length === 0 && unsavedDrafts.length === 0 && (
          <EmptyState
            icon={Icon}
            title={`No ${pluralLabel.toLowerCase()} added yet`}
            description={`Click "Add ${singularLabel}" to create your first numbered ${singularLabel.toLowerCase()} entry.`}
            action={
              <PrimaryButton size="sm" leftIcon={Plus} onClick={handleAddCard}>
                Add {singularLabel}
              </PrimaryButton>
            }
          />
        )}

        {/* Saved numbered entries */}
        {items.map((item, idx) => {
          if (editingId === item._id) {
            const initialValues = {};
            for (const f of fields) {
              initialValues[f.name] =
                f.type === 'date' ? formatDateForInput(item[f.name]) : item[f.name] || '';
            }
            return (
              <EntryFormCard
                key={item._id}
                index={idx}
                singularLabel={singularLabel}
                fields={fields}
                schema={schema}
                initialValues={initialValues}
                isNew={false}
                onSave={(values) => handleSaveEdit(item._id, values)}
                onCancel={() => setEditingId(null)}
                onRequestRemove={() => setPendingDelete({ type: 'saved', id: item._id })}
              />
            );
          }

          return (
            <article
              key={item._id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-tce-primary text-xs font-semibold text-white">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-semibold text-tce-primary">
                        {getTitle(item)}
                      </h4>
                      <StatusBadge variant="success">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>Saved</span>
                      </StatusBadge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">{getSubtitle(item)}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <SecondaryButton
                    size="sm"
                    variant="outline"
                    leftIcon={Pencil}
                    onClick={() => setEditingId(item._id)}
                  >
                    Edit {singularLabel}
                  </SecondaryButton>
                  <SecondaryButton
                    size="sm"
                    variant="danger"
                    leftIcon={Trash2}
                    onClick={() => setPendingDelete({ type: 'saved', id: item._id })}
                  >
                    Remove {singularLabel}
                  </SecondaryButton>
                </div>
              </div>

              <dl className="mt-4 grid gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2">
                {getMetaRows(item).map(({ label, value }) => (
                  <div key={label}>
                    <dt className="font-semibold text-slate-500">{label}</dt>
                    <dd className="mt-0.5 text-tce-text">{value}</dd>
                  </div>
                ))}
              </dl>
            </article>
          );
        })}

        {/* New unsaved entry cards */}
        {unsavedDrafts.map((draft, offset) => (
          <EntryFormCard
            key={draft.tempId}
            index={items.length + offset}
            singularLabel={singularLabel}
            fields={fields}
            schema={schema}
            initialValues={draft.values}
            isNew={true}
            onSave={(values) => handleSaveNew(draft.tempId, values)}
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
        title={`Remove ${singularLabel}?`}
        message={`Are you sure you want to remove this ${singularLabel.toLowerCase()} entry? This action cannot be undone.`}
        confirmLabel={`Remove ${singularLabel}`}
      />
    </Card>
  );
}
