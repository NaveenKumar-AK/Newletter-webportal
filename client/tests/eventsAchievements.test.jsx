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
  uploadNestedPhotograph: vi.fn(),
  updateNestedPhotograph: vi.fn(),
  removeNestedPhotograph: vi.fn(),
  uploadNestedDocument: vi.fn(),
  removeNestedDocument: vi.fn(),
  addNestedChart: vi.fn(),
  removeNestedChart: vi.fn(),
  fetchDocumentDownloadInfo: vi.fn(),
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

describe('Module 08: Dynamic Events, Achievements & Related Content Management', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('adds, validates, edits, and removes Event cards with A/B/C/D subsections and confirmation', async () => {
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
          photographs: [],
          documents: [],
          charts: [],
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
          photographs: [],
          documents: [],
          charts: [],
        },
      },
    });
    submissionService.removeEvent.mockResolvedValueOnce({ success: true });

    render(<EventsHarness />);

    expect(screen.getByText('0 Events Added')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: /add event/i })[0]);
    expect(screen.getByText('Event #1')).toBeInTheDocument();
    expect(screen.getByText('A. Event Details')).toBeInTheDocument();
    expect(screen.getByText('B. Event Photographs')).toBeInTheDocument();
    expect(screen.getByText('C. Related Documents')).toBeInTheDocument();
    expect(screen.getByText('D. Event Charts and Graphs')).toBeInTheDocument();

    // Blank submission triggers field-specific validation errors
    await user.click(screen.getByRole('button', { name: /save event/i }));
    expect(await screen.findByText('Date is required')).toBeInTheDocument();
    expect(screen.getByText(/event title is required/i)).toBeInTheDocument();
    expect(submissionService.addEvent).not.toHaveBeenCalled();

    // Fill all 8 fields and save
    fireEvent.change(screen.getByLabelText(/^event date/i), { target: { value: '2026-03-10' } });
    await user.type(screen.getByLabelText(/^event title/i), 'AI Conclave');
    await user.type(screen.getByLabelText(/^venue/i), 'Main Auditorium');
    await user.type(screen.getByLabelText(/^organising institution/i), 'TCE CSE');
    await user.type(screen.getByLabelText(/^key persons/i), 'Dr. Suresh');
    await user.type(screen.getByLabelText(/^designations/i), 'Chief Scientist');
    await user.type(screen.getByLabelText(/^participants \/ beneficiaries/i), '200 Students');
    await user.type(screen.getByLabelText(/^outcome/i), 'AI research track launched.');

    await user.click(screen.getByRole('button', { name: /save event/i }));

    expect(await screen.findByText('1 Event Added')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'AI Conclave' })).toBeInTheDocument();

    // Edit saved event
    await user.click(screen.getByRole('button', { name: /edit event/i }));
    const titleInput = screen.getByLabelText(/^event title/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'International AI Conclave');
    await user.click(screen.getByRole('button', { name: /save event/i }));

    expect(
      await screen.findByRole('heading', { name: 'International AI Conclave' }),
    ).toBeInTheDocument();

    // Remove with confirmation dialog
    await user.click(screen.getByRole('button', { name: /remove event/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /remove event/i }));

    await waitFor(() => {
      expect(submissionService.removeEvent).toHaveBeenCalledWith('sub1', 'ev1');
    });
    expect(await screen.findByText('0 Events Added')).toBeInTheDocument();
  });

  it('adds Achievement cards with only the 3 required fields (optional rank/prize/place not compulsory)', async () => {
    const user = userEvent.setup();
    submissionService.addAchievement.mockResolvedValueOnce({
      success: true,
      data: {
        item: {
          _id: 'ach1',
          achievementTitle: 'National FDP Participation',
          reportingPeriod: 'Jan 2026 – Mar 2026',
          description: 'Faculty completed 5-day FDP on AI systems.',
          photographs: [],
          documents: [],
          charts: [],
        },
      },
    });
    submissionService.removeAchievement.mockResolvedValueOnce({ success: true });

    render(<AchievementsHarness />);

    await user.click(screen.getAllByRole('button', { name: /add achievement/i })[0]);
    expect(screen.getByText('Achievement #1')).toBeInTheDocument();
    expect(screen.getByText('A. Achievement Details')).toBeInTheDocument();
    expect(screen.getByText('B. Achievement Photographs')).toBeInTheDocument();
    expect(screen.getByText('C. Achievement Related Documents')).toBeInTheDocument();
    expect(screen.getByText('D. Achievement Charts and Graphs')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /save achievement/i }));
    expect(await screen.findByText(/achievement \/ activity title is required/i)).toBeInTheDocument();

    // Fill ONLY the 3 required fields — leave Rank/Position, Prize Details, Place blank
    await user.type(
      screen.getByLabelText(/^achievement \/ activity title/i),
      'National FDP Participation',
    );
    await user.type(
      screen.getByLabelText(/^date or reporting period/i),
      'Jan 2026 – Mar 2026',
    );
    await user.type(
      screen.getByLabelText(/^description \/ details/i),
      'Faculty completed 5-day FDP on AI systems.',
    );

    await user.click(screen.getByRole('button', { name: /save achievement/i }));

    expect(await screen.findByText('1 Achievement Added')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'National FDP Participation' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /remove achievement/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /remove achievement/i }));

    await waitFor(() => {
      expect(submissionService.removeAchievement).toHaveBeenCalledWith('sub1', 'ach1');
    });
  });

  it('integrates the 4-session flow (Unit Details -> Events -> Achievements -> Verification & Review)', async () => {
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

    fireEvent.change(screen.getByLabelText(/Year Highlights - JAN 2026 - DEC 2026/i), {
      target: { value: makeWords(55) },
    });
    await user.click(screen.getByRole('button', { name: /^next$/i }));

    expect(await screen.findByText('Session 2: Events and Related Content')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^next$/i }));

    expect(await screen.findByText('Session 3: Achievements and Related Content')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^next$/i }));

    expect(
      await screen.findByText('Session 4: Verification and Final Review'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Supporting Data Classification/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /previous/i }));
    expect(screen.getByText('Session 3: Achievements and Related Content')).toBeInTheDocument();
  });
});
