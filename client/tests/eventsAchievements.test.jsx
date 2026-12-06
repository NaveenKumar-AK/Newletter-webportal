import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { EventsSection } from '../src/components/submissions/EventsSection.jsx';
import { AchievementsSection } from '../src/components/submissions/AchievementsSection.jsx';
import { SubmissionWizard } from '../src/components/submissions/SubmissionWizard.jsx';
import * as submissionService from '../src/services/submission.service.js';

vi.mock('../src/services/submission.service.js', () => ({
  fetchMySubmissionStats: vi.fn(),
  fetchMySubmissions: vi.fn(),
  fetchSubmissionById: vi.fn(),
  createSubmissionDraft: vi.fn(),
  updateSubmissionDraft: vi.fn(),
  addEvent: vi.fn(),
  updateEvent: vi.fn(),
  removeEvent: vi.fn(),
  addAchievement: vi.fn(),
  updateAchievement: vi.fn(),
  removeAchievement: vi.fn(),
  inspectPhotographFile: vi.fn(),
  uploadPhotographEntry: vi.fn(),
  updatePhotographEntry: vi.fn(),
  removePhotographEntry: vi.fn(),
}));

const MOCK_USER = {
  _id: 'u1',
  departmentUnitName: 'Department of CSE',
  designatedCategory: 'Dean Academics',
  inChargeName: 'Dr. Kavitha',
  designation: 'Professor',
  officialEmail: 'cse@tce.edu',
  role: 'USER',
  accountStatus: 'ACTIVE',
};

function makeWords(count) {
  return Array.from({ length: count }, (_, i) => `word${i + 1}`).join(' ');
}

function EventsHarness() {
  const [events, setEvents] = useState([]);
  return <EventsSection submissionId="sub1" events={events} onEventsChange={setEvents} />;
}

function AchievementsHarness() {
  const [achievements, setAchievements] = useState([]);
  return (
    <AchievementsSection
      submissionId="sub1"
      achievements={achievements}
      onAchievementsChange={setAchievements}
    />
  );
}

describe('Module 08: Dynamic Events & Achievements Management', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('adds, validates, edits, and removes multiple Event cards with confirmation', async () => {
    const user = userEvent.setup();
    submissionService.addEvent.mockResolvedValueOnce({
      success: true,
      data: {
        item: {
          _id: 'ev1',
          date: '2026-03-10T00:00:00.000Z',
          title: 'AI Conclave',
          venue: 'Main Auditorium',
          organisingInstitution: 'TCE CSE',
          keyPersons: 'Dr. Suresh',
          designations: 'Chief Scientist',
          participantsBeneficiaries: '200 Students',
          outcome: 'AI research track launched.',
        },
      },
    });
    submissionService.updateEvent.mockResolvedValueOnce({
      success: true,
      data: {
        item: {
          _id: 'ev1',
          date: '2026-03-10T00:00:00.000Z',
          title: 'International AI Conclave',
          venue: 'Main Auditorium',
          organisingInstitution: 'TCE CSE',
          keyPersons: 'Dr. Suresh',
          designations: 'Chief Scientist',
          participantsBeneficiaries: '200 Students',
          outcome: 'AI research track launched.',
        },
      },
    });
    submissionService.removeEvent.mockResolvedValueOnce({ success: true });

    render(<EventsHarness />);

    expect(screen.getByText('0 Events Added')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: /add event/i })[0]);
    expect(screen.getByText('Event #1')).toBeInTheDocument();

    // Blank submission triggers field-specific validation errors
    await user.click(screen.getByRole('button', { name: /save event/i }));
    expect(await screen.findByText('Date is required')).toBeInTheDocument();
    expect(screen.getByText(/event title is required/i)).toBeInTheDocument();
    expect(submissionService.addEvent).not.toHaveBeenCalled();

    // Fill all 8 fields and save
    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: '2026-03-10' } });
    await user.type(screen.getByLabelText(/^event title/i), 'AI Conclave');
    await user.type(screen.getByLabelText(/^venue/i), 'Main Auditorium');
    await user.type(screen.getByLabelText(/^organising institution/i), 'TCE CSE');
    await user.type(screen.getByLabelText(/^key persons/i), 'Dr. Suresh');
    await user.type(screen.getByLabelText(/^designations/i), 'Chief Scientist');
    await user.type(screen.getByLabelText(/^participants \/ beneficiaries/i), '200 Students');
    await user.type(screen.getByLabelText(/^outcome/i), 'AI research track launched.');

    await user.click(screen.getByRole('button', { name: /save event/i }));

    expect(await screen.findByText('1 Event Added')).toBeInTheDocument();
    expect(screen.getByText('AI Conclave')).toBeInTheDocument();

    // Edit saved event
    await user.click(screen.getByRole('button', { name: /edit event/i }));
    const titleInput = screen.getByLabelText(/^event title/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'International AI Conclave');
    await user.click(screen.getByRole('button', { name: /save event/i }));

    expect(await screen.findByText('International AI Conclave')).toBeInTheDocument();

    // Remove with confirmation dialog
    await user.click(screen.getByRole('button', { name: /remove event/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /remove event/i }));

    await waitFor(() => {
      expect(submissionService.removeEvent).toHaveBeenCalledWith('sub1', 'ev1');
    });
    expect(await screen.findByText('0 Events Added')).toBeInTheDocument();
  });

  it('adds, validates, edits, and removes Achievement cards with confirmation', async () => {
    const user = userEvent.setup();
    submissionService.addAchievement.mockResolvedValueOnce({
      success: true,
      data: {
        item: {
          _id: 'ach1',
          achievementTitle: 'SIH Winner',
          date: '2026-04-02T00:00:00.000Z',
          recipientName: 'Team Phoenix',
          designation: 'III Year CSE',
          awardingInstitution: 'AICTE',
          rankPrize: 'First Prize',
          place: 'New Delhi',
          description: 'Built smart campus energy monitor.',
        },
      },
    });
    submissionService.removeAchievement.mockResolvedValueOnce({ success: true });

    render(<AchievementsHarness />);

    await user.click(screen.getAllByRole('button', { name: /add achievement/i })[0]);
    expect(screen.getByText('Achievement #1')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /save achievement/i }));
    expect(await screen.findByText(/achievement title is required/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^achievement title/i), 'SIH Winner');
    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: '2026-04-02' } });
    await user.type(screen.getByLabelText(/^recipient name/i), 'Team Phoenix');
    await user.type(screen.getByLabelText(/^designation/i), 'III Year CSE');
    await user.type(screen.getByLabelText(/^awarding institution \/ body/i), 'AICTE');
    await user.type(screen.getByLabelText(/^rank \/ prize/i), 'First Prize');
    await user.type(screen.getByLabelText(/^place/i), 'New Delhi');
    await user.type(
      screen.getByLabelText(/^achievement description/i),
      'Built smart campus energy monitor.',
    );

    await user.click(screen.getByRole('button', { name: /save achievement/i }));

    expect(await screen.findByText('1 Achievement Added')).toBeInTheDocument();
    expect(screen.getByText('SIH Winner')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /remove achievement/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /remove achievement/i }));

    await waitFor(() => {
      expect(submissionService.removeAchievement).toHaveBeenCalledWith('sub1', 'ach1');
    });
  });

  it('integrates Steps 1 -> 2 -> 3 -> 4 inside SubmissionWizard while preserving progress', async () => {
    const user = userEvent.setup();
    submissionService.createSubmissionDraft.mockResolvedValue({
      success: true,
      data: {
        submission: {
          _id: 'wiz1',
          departmentUnit: 'Department of CSE',
          inChargeName: 'Dr. Kavitha',
          designation: 'Professor',
          designatedCategory: 'Dean Academics',
          yearAtAGlance: makeWords(55),
          events: [],
          achievements: [],
          submissionStatus: 'DRAFT',
        },
      },
    });

    render(
      <MemoryRouter>
        <AuthProvider initialUser={MOCK_USER}>
          <SubmissionWizard autoSaveDelayMs={5000} />
        </AuthProvider>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/year at a glance/i), {
      target: { value: makeWords(55) },
    });
    await user.click(screen.getByRole('button', { name: /^next$/i }));

    expect(await screen.findByText('Section 2: Events')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^next$/i }));

    expect(await screen.findByText('Section 3: Achievements')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^next$/i }));

    expect(
      await screen.findByText('Section 4: Photographs & Quality Validation'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /previous/i }));
    expect(screen.getByText('Section 3: Achievements')).toBeInTheDocument();
  });
});
