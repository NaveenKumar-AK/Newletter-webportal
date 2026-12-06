import React from 'react';
import { useParams } from 'react-router-dom';
import { SubmissionWizard } from '../../components/submissions/SubmissionWizard.jsx';

export function EditSubmissionPage() {
  const { id } = useParams();
  return <SubmissionWizard submissionId={id} />;
}
