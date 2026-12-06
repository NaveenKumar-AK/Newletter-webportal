import React from 'react';
import { Award } from 'lucide-react';
import { RepeatableEntrySection, formatDateForInput } from './RepeatableEntrySection.jsx';
import { achievementFormSchema } from '../../validations/submission.validation.js';
import {
  addAchievement,
  removeAchievement,
  updateAchievement,
} from '../../services/submission.service.js';

const ACHIEVEMENT_FIELDS = [
  {
    name: 'achievementTitle',
    label: 'Achievement Title',
    placeholder: 'e.g., Smart India Hackathon National Winner',
  },
  { name: 'date', label: 'Date', type: 'date' },
  {
    name: 'recipientName',
    label: 'Recipient Name',
    placeholder: 'e.g., Ms. A. Divya & Team',
  },
  {
    name: 'designation',
    label: 'Designation',
    placeholder: 'e.g., III Year B.E. CSE / Assistant Professor',
  },
  {
    name: 'awardingInstitution',
    label: 'Awarding Institution / Body',
    placeholder: 'e.g., Ministry of Education & AICTE',
  },
  {
    name: 'rankPrize',
    label: 'Rank / Prize',
    placeholder: 'e.g., First Prize (₹1,00,000)',
  },
  {
    name: 'place',
    label: 'Place',
    placeholder: 'e.g., New Delhi',
    fullWidth: true,
  },
  {
    name: 'description',
    label: 'Achievement Description',
    type: 'textarea',
    placeholder: 'Summarize the award criteria, innovation, and impact...',
  },
];

const EMPTY_ACHIEVEMENT = {
  achievementTitle: '',
  date: '',
  recipientName: '',
  designation: '',
  awardingInstitution: '',
  rankPrize: '',
  place: '',
  description: '',
};

export function AchievementsSection({
  submissionId,
  achievements = [],
  onAchievementsChange,
  onDraftDirtyChange,
}) {
  const handleAdd = async (values) => {
    const res = await addAchievement(submissionId, values);
    const created = res?.data?.item;
    if (created) {
      onAchievementsChange([...achievements, created]);
    }
    return created;
  };

  const handleUpdate = async (itemId, values) => {
    const res = await updateAchievement(submissionId, itemId, values);
    const updated = res?.data?.item;
    if (updated) {
      onAchievementsChange(
        achievements.map((item) => (item._id === itemId ? updated : item)),
      );
    }
    return updated;
  };

  const handleRemove = async (itemId) => {
    await removeAchievement(submissionId, itemId);
    onAchievementsChange(achievements.filter((item) => item._id !== itemId));
  };

  return (
    <RepeatableEntrySection
      title="Section 3: Achievements"
      subtitle="Record faculty, student, research, and institutional awards and recognitions."
      singularLabel="Achievement"
      pluralLabel="Achievements"
      icon={Award}
      items={achievements}
      fields={ACHIEVEMENT_FIELDS}
      schema={achievementFormSchema}
      emptyDefaults={EMPTY_ACHIEVEMENT}
      getTitle={(ach) => ach.achievementTitle}
      getSubtitle={(ach) =>
        `${formatDateForInput(ach.date)} • ${ach.rankPrize} • ${ach.place}`
      }
      getMetaRows={(ach) => [
        { label: 'Recipient', value: `${ach.recipientName} (${ach.designation})` },
        { label: 'Awarding Institution / Body', value: ach.awardingInstitution },
        { label: 'Rank / Prize & Place', value: `${ach.rankPrize}, ${ach.place}` },
        { label: 'Description', value: ach.description },
      ]}
      onAdd={handleAdd}
      onUpdate={handleUpdate}
      onRemove={handleRemove}
      onDraftDirtyChange={onDraftDirtyChange}
    />
  );
}
