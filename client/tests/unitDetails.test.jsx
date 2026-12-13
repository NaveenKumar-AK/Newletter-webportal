import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { AppRoutes } from '../src/App.jsx';
import { SubmissionWizard } from '../src/components/submissions/SubmissionWizard.jsx';
import * as submissionService from '../src/services/submission.service.js';
import { countWords } from '../src/utils/wordCount.js';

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

function makeWords(count, sep = ' ') {
  return Array.from({ length: count }, (_, i) => `word${i + 1}`).join(sep);
}

describe('Module 07: Submission Form Unit Details, Word Counter & Draft Auto-Save', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('normalizes whitespace in word counter and blocks progression for 35 or 75 words while allowing 50 and 65 words', async () => {
    const user = userEvent.setup();
    submissionService.createSubmissionDraft.mockResolvedValue({
      success: true,
      data: {
        submission: {
          _id: 'sub123',
          departmentUnit: 'Department of CSE',
          inChargeName: 'Dr. Kavitha',
          designation: 'Professor',
          designatedCategory: 'Dean Academics',
          yearAtAGlance: makeWords(50),
          submissionStatus: 'DRAFT',
        },
      },
    });
    submissionService.updateSubmissionDraft.mockResolvedValue({
      success: true,
      data: {
        submission: {
          _id: 'sub123',
          departmentUnit: 'Department of CSE',
          inChargeName: 'Dr. Kavitha',
          designation: 'Professor',
          designatedCategory: 'Dean Academics',
          yearAtAGlance: makeWords(65),
          submissionStatus: 'DRAFT',
        },
      },
    });

    expect(countWords('one   two\n\nthree   ')).toBe(3);

    render(
      <MemoryRouter initialEntries={['/user/submissions/new']}>
        <AuthProvider initialUser={MOCK_USER}>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    const textarea = screen.getByLabelText(/Year Highlights - JAN 2026 - DEC 2026/i);

    // 35 words -> Invalid, prevents Next
    fireEvent.change(textarea, { target: { value: makeWords(35, '   ') } });
    expect(screen.getByText(/35 \/ 50–70 words/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^next$/i }));
    expect(await screen.findByText(/must be at least 50 words \(currently 35 words\)/i)).toBeInTheDocument();
    expect(screen.queryByText('Session 2: Events and Related Content')).not.toBeInTheDocument();

    // 75 words -> Invalid, prevents Next
    fireEvent.change(textarea, { target: { value: makeWords(75) } });
    expect(screen.getByText(/75 \/ 50–70 words/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^next$/i }));
    expect(await screen.findByText(/cannot exceed 70 words \(currently 75 words\)/i)).toBeInTheDocument();
    expect(screen.queryByText('Session 2: Events and Related Content')).not.toBeInTheDocument();

    // 50 words -> Valid, advances to Step 2 and preserves state on Previous
    fireEvent.change(textarea, { target: { value: makeWords(50, '  ') } });
    expect(screen.getByText(/50 \/ 50–70 words — valid/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^next$/i }));

    expect(await screen.findByText('Session 2: Events and Related Content')).toBeInTheDocument();

    // Previous preserves fields
    await user.click(screen.getByRole('button', { name: /previous/i }));
    expect(screen.getByLabelText(/Year Highlights - JAN 2026 - DEC 2026/i)).toHaveValue(makeWords(50, '  '));

    // 65 words -> Valid
    fireEvent.change(screen.getByLabelText(/Year Highlights - JAN 2026 - DEC 2026/i), {
      target: { value: makeWords(65) },
    });
    await user.click(screen.getByRole('button', { name: /^next$/i }));
    expect(await screen.findByText('Session 2: Events and Related Content')).toBeInTheDocument();
  });

  it('auto-saves drafts, saves manually via Save Draft, and restores existing draft from backend', async () => {
    const user = userEvent.setup();
    submissionService.createSubmissionDraft.mockResolvedValue({
      success: true,
      data: {
        submission: {
          _id: 'auto123',
          departmentUnit: 'Department of CSE',
          inChargeName: 'Dr. Kavitha',
          designation: 'Professor',
          designatedCategory: 'Dean Academics',
          yearAtAGlance: makeWords(20),
          submissionStatus: 'DRAFT',
        },
      },
    });

    const firstRender = render(
      <MemoryRouter>
        <AuthProvider initialUser={MOCK_USER}>
          <SubmissionWizard autoSaveDelayMs={50} />
        </AuthProvider>
      </MemoryRouter>,
    );

    const textarea = screen.getByLabelText(/Year Highlights - JAN 2026 - DEC 2026/i);
    fireEvent.change(textarea, { target: { value: makeWords(20) } });

    // Auto-save fires after debounce
    await waitFor(() => {
      expect(submissionService.createSubmissionDraft).toHaveBeenCalledWith(
        expect.objectContaining({
          yearAtAGlance: makeWords(20),
          validateUnitDetails: false,
        }),
      );
    });

    // Manual Save Draft updates existing draft
    submissionService.updateSubmissionDraft.mockResolvedValue({
      success: true,
      data: { submission: { _id: 'auto123' } },
    });
    await user.click(screen.getByRole('button', { name: /save draft/i }));
    await waitFor(() => {
      expect(submissionService.updateSubmissionDraft).toHaveBeenCalledWith(
        'auto123',
        expect.objectContaining({ validateUnitDetails: false }),
      );
    });

    firstRender.unmount();

    // Restoring saved draft on /user/submissions/:id/edit
    submissionService.fetchSubmissionById.mockResolvedValue({
      success: true,
      data: {
        submission: {
          _id: 'auto123',
          departmentUnit: 'Restored CSE Unit',
          inChargeName: 'Dr. Restored Name',
          designation: 'Head of Dept',
          designatedCategory: 'Dean Academics',
          reportingYear: 2026,
          yearAtAGlance: makeWords(55),
          submissionStatus: 'DRAFT',
        },
      },
    });

    render(
      <MemoryRouter initialEntries={['/user/submissions/auto123/edit']}>
        <AuthProvider initialUser={MOCK_USER}>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByDisplayValue('Restored CSE Unit')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Dr. Restored Name')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Head of Dept')).toBeInTheDocument();
    expect(screen.getByText(/55 \/ 50–70 words — valid/i)).toBeInTheDocument();
  });
});
