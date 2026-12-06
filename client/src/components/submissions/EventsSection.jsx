import React from 'react';
import { CalendarDays } from 'lucide-react';
import { RepeatableEntrySection, formatDateForInput } from './RepeatableEntrySection.jsx';
import { eventFormSchema } from '../../validations/submission.validation.js';
import { addEvent, removeEvent, updateEvent } from '../../services/submission.service.js';

const EVENT_FIELDS = [
  { name: 'date', label: 'Date', type: 'date' },
  { name: 'title', label: 'Event Title', placeholder: 'e.g., National Symposium on AI' },
  { name: 'venue', label: 'Venue', placeholder: 'e.g., TCE Main Auditorium' },
  {
    name: 'organisingInstitution',
    label: 'Organising Institution',
    placeholder: 'e.g., Department of CSE, TCE',
  },
  {
    name: 'keyPersons',
    label: 'Key Persons',
    placeholder: 'e.g., Dr. R. Krishnan, Chief Guest',
  },
  {
    name: 'designations',
    label: 'Designations',
    placeholder: 'e.g., Principal Scientist, CSIR',
  },
  {
    name: 'participantsBeneficiaries',
    label: 'Participants / Beneficiaries',
    placeholder: 'e.g., 240 UG & PG Students',
    fullWidth: true,
  },
  {
    name: 'outcome',
    label: 'Outcome',
    type: 'textarea',
    placeholder: 'Describe measurable outcomes, MoUs, skills gained, or collaborations...',
  },
];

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

export function EventsSection({
  submissionId,
  events = [],
  onEventsChange,
  onDraftDirtyChange,
}) {
  const handleAdd = async (values) => {
    const res = await addEvent(submissionId, values);
    const created = res?.data?.item;
    if (created) {
      onEventsChange([...events, created]);
    }
    return created;
  };

  const handleUpdate = async (itemId, values) => {
    const res = await updateEvent(submissionId, itemId, values);
    const updated = res?.data?.item;
    if (updated) {
      onEventsChange(events.map((ev) => (ev._id === itemId ? updated : ev)));
    }
    return updated;
  };

  const handleRemove = async (itemId) => {
    await removeEvent(submissionId, itemId);
    onEventsChange(events.filter((ev) => ev._id !== itemId));
  };

  return (
    <RepeatableEntrySection
      title="Section 2: Events"
      subtitle="Add conferences, workshops, seminars, guest lectures, and institutional events organized in 2026."
      singularLabel="Event"
      pluralLabel="Events"
      icon={CalendarDays}
      items={events}
      fields={EVENT_FIELDS}
      schema={eventFormSchema}
      emptyDefaults={EMPTY_EVENT}
      getTitle={(ev) => ev.title}
      getSubtitle={(ev) => `${formatDateForInput(ev.date)} • ${ev.venue}`}
      getMetaRows={(ev) => [
        { label: 'Organising Institution', value: ev.organisingInstitution },
        { label: 'Participants / Beneficiaries', value: ev.participantsBeneficiaries },
        { label: 'Key Persons', value: `${ev.keyPersons} (${ev.designations})` },
        { label: 'Outcome', value: ev.outcome },
      ]}
      onAdd={handleAdd}
      onUpdate={handleUpdate}
      onRemove={handleRemove}
      onDraftDirtyChange={onDraftDirtyChange}
    />
  );
}
