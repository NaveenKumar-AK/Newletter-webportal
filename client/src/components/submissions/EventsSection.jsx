import React, { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CalendarDays,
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
import { eventFormSchema } from '../../validations/submission.validation.js';
import { addEvent, removeEvent, updateEvent } from '../../services/submission.service.js';
import { notify } from '../../utils/toast.js';

const EMPTY_EVENT = {
  date: '',
  title: '',
  venue: '',
  organisingInstitution: '',
  keyPersons: '',
  designations: '',
  participantsBeneficiaries: '',
  outcome: '',
};

function EventDetailsForm({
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
    resolver: zodResolver(eventFormSchema),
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
      setServerError(err.normalizedMessage || 'Failed to save event details.');
    }
  };

  return (
    <form onSubmit={handleSubmit(submitForm)} noValidate className="space-y-4">
      {serverError && (
        <AlertBanner variant="error" title="Unable to save Event">
          {serverError}
        </AlertBanner>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormInput
          label="Event Date"
          type="date"
          required
          error={errors.date?.message}
          {...register('date')}
        />
        <FormInput
          label="Event Title"
          required
          placeholder="e.g., National Symposium on AI"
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
          label="Organising Institution"
          required
          placeholder="e.g., Department of CSE, TCE"
          error={errors.organisingInstitution?.message}
          {...register('organisingInstitution')}
        />
        <FormInput
          label="Key Persons"
          required
          placeholder="e.g., Dr. R. Krishnan, Chief Guest"
          error={errors.keyPersons?.message}
          {...register('keyPersons')}
        />
        <FormInput
          label="Designations"
          required
          placeholder="e.g., Principal Scientist, CSIR"
          error={errors.designations?.message}
          {...register('designations')}
        />
        <div className="sm:col-span-2">
          <FormInput
            label="Participants / Beneficiaries"
            required
            placeholder="e.g., 240 UG & PG Students"
            error={errors.participantsBeneficiaries?.message}
            {...register('participantsBeneficiaries')}
          />
        </div>
        <div className="sm:col-span-2">
          <FormTextarea
            label="Outcome"
            required
            rows={3}
            placeholder="Describe measurable outcomes, MoUs, skills gained, or collaborations..."
            error={errors.outcome?.message}
            {...register('outcome')}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
        {!isNew && (
          <SecondaryButton type="button" size="sm" variant="outline" leftIcon={X} onClick={onCancel}>
            Cancel
          </SecondaryButton>
        )}
        <PrimaryButton type="submit" size="sm" leftIcon={Save} isLoading={isSubmitting}>
          Save Event
        </PrimaryButton>
      </div>
    </form>
  );
}

function EventCard({
  index,
  submissionId,
  event,
  isNew = false,
  isEditing = false,
  onStartEdit,
  onCancelEdit,
  onSaveDetails,
  onEventUpdated,
  onRequestRemove,
  onPhotoDirtyChange,
}) {
  const initialValues = isNew
    ? event.values
    : {
        date: formatDateForInput(event.date),
        title: event.title || '',
        venue: event.venue || '',
        organisingInstitution: event.organisingInstitution || '',
        keyPersons: event.keyPersons || '',
        designations: event.designations || '',
        participantsBeneficiaries: event.participantsBeneficiaries || '',
        outcome: event.outcome || '',
      };

  const eventId = isNew ? null : event._id;
  const photographs = event.photographs || [];
  const documents = event.documents || [];
  const charts = event.charts || [];

  return (
    <article
      data-testid={eventId ? `event-card-${eventId}` : `event-card-draft-${index}`}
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
                {isNew ? `Event #${index + 1}` : event.title}
              </h4>
              <StatusBadge variant={isNew || isEditing ? 'warning' : 'success'}>
                {!isNew && !isEditing && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                <span>{isNew ? 'Unsaved Entry' : isEditing ? 'Editing' : 'Saved'}</span>
              </StatusBadge>
            </div>
            {!isNew && (
              <p className="mt-0.5 text-xs text-slate-600">
                {formatDateForInput(event.date)} • {event.venue}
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
              Edit Event
            </SecondaryButton>
          )}
          <SecondaryButton
            type="button"
            size="sm"
            variant="danger"
            leftIcon={Trash2}
            onClick={onRequestRemove}
          >
            Remove Event
          </SecondaryButton>
        </div>
      </div>

      {/* A. Event Details */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h5 className="text-sm font-semibold text-tce-primary">A. Event Details</h5>
        {isNew || isEditing ? (
          <EventDetailsForm
            initialValues={initialValues}
            isNew={isNew}
            onSave={onSaveDetails}
            onCancel={onCancelEdit}
          />
        ) : (
          <dl className="grid gap-3 text-xs sm:grid-cols-2">
            <div>
              <dt className="font-semibold text-slate-500">Event Date</dt>
              <dd className="mt-0.5 text-tce-text">{formatDateForInput(event.date)}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-500">Event Title</dt>
              <dd className="mt-0.5 text-tce-text">{event.title}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-500">Venue</dt>
              <dd className="mt-0.5 text-tce-text">{event.venue}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-500">Organising Institution</dt>
              <dd className="mt-0.5 text-tce-text">{event.organisingInstitution}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-500">Key Persons</dt>
              <dd className="mt-0.5 text-tce-text">{event.keyPersons}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-500">Designations</dt>
              <dd className="mt-0.5 text-tce-text">{event.designations}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="font-semibold text-slate-500">Participants / Beneficiaries</dt>
              <dd className="mt-0.5 text-tce-text">{event.participantsBeneficiaries}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="font-semibold text-slate-500">Outcome</dt>
              <dd className="mt-0.5 whitespace-pre-line text-tce-text">{event.outcome}</dd>
            </div>
          </dl>
        )}
      </section>

      {/* B. Event Photographs */}
      <NestedPhotographsPanel
        submissionId={submissionId}
        parentType="events"
        parentId={eventId}
        mode="event"
        heading="B. Event Photographs"
        photographs={photographs}
        onPhotographsChange={(nextPhotos) =>
          onEventUpdated({ ...event, photographs: nextPhotos })
        }
        onDraftDirtyChange={onPhotoDirtyChange}
      />

      {/* C. Related Documents */}
      <NestedDocumentsPanel
        submissionId={submissionId}
        parentType="events"
        parentId={eventId}
        heading="C. Related Documents"
        documents={documents}
        onDocumentsChange={(nextDocs) =>
          onEventUpdated({ ...event, documents: nextDocs })
        }
      />

      {/* D. Event Charts and Graphs */}
      <NestedChartsPanel
        submissionId={submissionId}
        parentType="events"
        parentId={eventId}
        heading="D. Event Charts and Graphs"
        charts={charts}
        onChartsChange={(nextCharts) =>
          onEventUpdated({ ...event, charts: nextCharts })
        }
      />
    </article>
  );
}

export function EventsSection({
  submissionId,
  events = [],
  onEventsChange,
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
      { tempId: `temp-ev-${Date.now()}-${prev.length}`, values: { ...EMPTY_EVENT } },
    ]);
  };

  const handleSaveNew = async (tempId, values) => {
    const res = await addEvent(submissionId, values);
    const created = res?.data?.item;
    if (created) {
      onEventsChange([...events, created]);
      setUnsavedDrafts((prev) => prev.filter((d) => d.tempId !== tempId));
      notify.success('Event saved. You can now attach event photographs, documents, and charts.');
    }
    return created;
  };

  const handleSaveEdit = async (itemId, values) => {
    const res = await updateEvent(submissionId, itemId, values);
    const updated = res?.data?.item;
    if (updated) {
      onEventsChange(events.map((ev) => (ev._id === itemId ? updated : ev)));
      setEditingId(null);
      notify.success('Event updated');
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
      await removeEvent(submissionId, pendingDelete.id);
      onEventsChange(events.filter((ev) => ev._id !== pendingDelete.id));
      if (editingId === pendingDelete.id) setEditingId(null);
      setDirtyPhotoParents((prev) => {
        const next = { ...prev };
        delete next[pendingDelete.id];
        return next;
      });
      notify.info('Event and its associated attachments removed');
      setPendingDelete(null);
    } catch (err) {
      notify.error(err.normalizedMessage || 'Failed to remove event.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Card
      title="Session 2: Events and Related Content"
      subtitle="Add departmental events along with each event's photographs, related documents, and optional charts."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge variant={events.length > 0 ? 'success' : 'neutral'}>
            {events.length} {events.length === 1 ? 'Event' : 'Events'} Added
          </StatusBadge>
          <PrimaryButton type="button" size="sm" leftIcon={Plus} onClick={handleAddCard}>
            Add Event
          </PrimaryButton>
        </div>
      }
    >
      <div className="space-y-5">
        {events.length === 0 && unsavedDrafts.length === 0 && (
          <EmptyState
            icon={CalendarDays}
            title="No events added yet"
            description='Click "Add Event" to create an event card with Event Details, Event Photographs, Related Documents, and optional Charts.'
            action={
              <PrimaryButton type="button" size="sm" leftIcon={Plus} onClick={handleAddCard}>
                Add Event
              </PrimaryButton>
            }
          />
        )}

        {events.map((ev, idx) => (
          <EventCard
            key={ev._id}
            index={idx}
            submissionId={submissionId}
            event={ev}
            isNew={false}
            isEditing={editingId === ev._id}
            onStartEdit={() => setEditingId(ev._id)}
            onCancelEdit={() => setEditingId(null)}
            onSaveDetails={(values) => handleSaveEdit(ev._id, values)}
            onEventUpdated={(updatedEv) =>
              onEventsChange(events.map((item) => (item._id === ev._id ? updatedEv : item)))
            }
            onRequestRemove={() => setPendingDelete({ type: 'saved', id: ev._id })}
            onPhotoDirtyChange={(dirty) => setPhotoDirty(ev._id, dirty)}
          />
        ))}

        {unsavedDrafts.map((draft, offset) => (
          <EventCard
            key={draft.tempId}
            index={events.length + offset}
            submissionId={submissionId}
            event={draft}
            isNew={true}
            isEditing={true}
            onSaveDetails={(values) => handleSaveNew(draft.tempId, values)}
            onEventUpdated={() => {}}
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
        title="Remove Event?"
        message="Are you sure you want to remove this event and all of its associated photographs, documents, and charts? This action cannot be undone."
        confirmLabel="Remove Event"
      />
    </Card>
  );
}
