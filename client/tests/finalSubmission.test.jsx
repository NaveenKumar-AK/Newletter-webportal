import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { SubmissionWizard } from '../src/components/submissions/SubmissionWizard.jsx';
import {
  FinalValidationSummary,
  VERIFICATION_STATEMENT,
} from '../src/components/submissions/FinalValidationSummary.jsx';
import { SubmissionDetailPage } from '../src/pages/user/SubmissionDetailPage.jsx';
import * as submissionService from '../src/services/submission.service.js';

vi.mock('../src/services/submission.service.js', () => ({
  fetchMySubmissionStats: vi.fn(),
  fetchMySubmissions: vi.fn(),
  fetchSubmissionById: vi.fn(),
  fetchSubmissionLogs: vi.fn(),
  createSubmissionDraft: vi.fn(),
  updateSubmissionDraft: vi.fn(),
  submitFinalSubmission: vi.fn(),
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

function renderWithAuth(ui, initialEntries = ['/user/submissions/sub1/edit']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider initialUser={MOCK_USER}>{ui}</AuthProvider>
    </MemoryRouter>,
  );
}

describe('Module 11: Final Submission Validation Summary, Verification & 4-Session Workflow UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('displays Verification Statement before Validation Summary, shows 10 section statuses, and jumps to errors', async () => {
    const user = userEvent.setup();
    const jumpSpy = vi.fn();

    render(
      <FinalValidationSummary
        unitValues={{
          departmentUnit: 'Department of CSE',
          designatedCategory: 'Dean Academics',
          inChargeName: 'Dr. Kavitha',
          designation: 'Professor',
          yearAtAGlance: makeWords(25), // Invalid (<50 words)
        }}
        events={[]}
        achievements={[]}
        verificationConfirmed={false}
        onVerificationChange={vi.fn()}
        onJumpToStep={jumpSpy}
      />,
    );

    // Verification Statement appears BEFORE Validation Summary in DOM order
    const statementHeading = screen.getByText('A. Verification Statement');
    const summaryHeading = screen.getByText('B. Validation Summary');
    expect(
      statementHeading.compareDocumentPosition(summaryHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(screen.getByText(VERIFICATION_STATEMENT)).toBeInTheDocument();

    expect(screen.getByTestId('validation-section-unitDetails')).toHaveTextContent('Complete');
    expect(screen.getByTestId('validation-section-yearHighlights')).toHaveTextContent('Incomplete');
    expect(screen.getByTestId('validation-section-events')).toHaveTextContent('Not Applicable');
    expect(screen.getByTestId('validation-section-eventPhotographs')).toHaveTextContent('Not Applicable');
    expect(screen.getByTestId('validation-section-eventDocuments')).toHaveTextContent('Not Applicable');
    expect(screen.getByTestId('validation-section-eventCharts')).toHaveTextContent('Not Applicable');
    expect(screen.getByTestId('validation-section-achievements')).toHaveTextContent('Not Applicable');
    expect(screen.getByTestId('validation-section-achievementPhotographs')).toHaveTextContent('Not Applicable');
    expect(screen.getByTestId('validation-section-achievementDocuments')).toHaveTextContent('Not Applicable');
    expect(screen.getByTestId('validation-section-achievementCharts')).toHaveTextContent('Not Applicable');

    await user.click(screen.getByRole('button', { name: /Fix Year Highlights/i }));
    expect(jumpSpy).toHaveBeenCalledWith(0);
  });

  it('requires verification checkbox, prevents duplicate submission clicks, and shows Success Screen on submit', async () => {
    const user = userEvent.setup();
    const validDraft = {
      _id: 'sub111',
      title: 'CSE Annual Newsletter 2026',
      description: 'Department highlights for the 2026 annual newsletter.',
      departmentUnit: 'Department of CSE',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Kavitha',
      designation: 'Professor',
      reportingYear: 2026,
      yearAtAGlance: makeWords(58),
      events: [],
      achievements: [],
      submissionStatus: 'DRAFT',
    };

    submissionService.fetchSubmissionById.mockResolvedValue({
      success: true,
      data: { submission: validDraft },
    });
    submissionService.updateSubmissionDraft.mockResolvedValue({
      success: true,
      data: { submission: validDraft },
    });

    let resolveSubmit;
    submissionService.submitFinalSubmission.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSubmit = resolve;
        }),
    );

    renderWithAuth(<SubmissionWizard submissionId="sub111" autoSaveDelayMs={60000} />);

    // Wait for draft load and navigate Steps 1 -> 2 -> 3 -> 4
    await screen.findByDisplayValue('Department of CSE');
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    await screen.findByText('Session 2: Events and Related Content');
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    await screen.findByText('Session 3: Achievements and Related Content');
    await user.click(screen.getByRole('button', { name: /^Next$/i }));

    expect(await screen.findByText('Session 4: Verification and Final Review')).toBeInTheDocument();

    // Ensure no unrelated document/chart/value/unit/supporting-data inputs exist in Session 4
    expect(screen.queryByText(/Supporting Data Classification/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Value/i)).not.toBeInTheDocument();

    const submitBtn = await screen.findByRole('button', { name: /Validate and Submit/i });
    expect(submitBtn).toBeDisabled();

    // Verification Routing is the final component in Session 4
    const sectorSelector = screen.getByLabelText(/Sector Administrator for Verification/);
    expect(sectorSelector.querySelectorAll('option')).toHaveLength(19);
    await user.selectOptions(sectorSelector, 'Registrar');

    // Check mandatory verification statement
    const checkbox = screen.getByLabelText(new RegExp(VERIFICATION_STATEMENT, 'i'));
    await user.click(checkbox);
    expect(submitBtn).toBeEnabled();

    // Open confirmation dialog and confirm
    await user.click(submitBtn);
    const confirmBtn = await screen.findByRole('button', { name: /Confirm & Submit/i });
    await user.click(confirmBtn);

    await user.click(confirmBtn);
    expect(submissionService.submitFinalSubmission).toHaveBeenCalledTimes(1);
    expect(submissionService.submitFinalSubmission).toHaveBeenCalledWith(
      'sub111',
      expect.objectContaining({
        verificationConfirmed: true,
        idempotencyKey: expect.any(String),
      }),
    );
    expect(submissionService.updateSubmissionDraft).toHaveBeenCalledWith(
      'sub111',
      expect.objectContaining({ designatedCategory: 'Registrar' }),
    );

    resolveSubmit({
      success: true,
      data: {
        submission: {
          ...validDraft,
          submissionStatus: 'SUBMITTED',
          submittedAt: '2026-06-15T10:30:00.000Z',
        },
      },
    });

    expect(
      await screen.findByText(
        'Your Annual Newsletter 2026 submission has been successfully submitted.',
      ),
    ).toBeInTheDocument();
  });

  it('locks editing once submission is SUBMITTED or APPROVED', async () => {
    submissionService.fetchSubmissionById.mockResolvedValue({
      success: true,
      data: {
        submission: {
          _id: 'sub222',
          departmentUnit: 'Department of CSE',
          submissionStatus: 'SUBMITTED',
          yearAtAGlance: makeWords(55),
        },
      },
    });

    renderWithAuth(<SubmissionWizard submissionId="sub222" autoSaveDelayMs={60000} />);

    expect(await screen.findByTestId('submission-locked-notice')).toBeInTheDocument();
    expect(screen.getByText(/cannot be modified/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save Draft/i })).not.toBeInTheDocument();
  });

  it('prominently displays CHANGES_REQUESTED admin remarks and ReviewLog history on detail page', async () => {
    submissionService.fetchSubmissionById.mockResolvedValue({
      success: true,
      data: {
        submission: {
          _id: 'sub333',
          departmentUnit: 'Department of CSE',
          inChargeName: 'Dr. Kavitha',
          designation: 'Professor',
          reportingYear: 2026,
          yearAtAGlance: makeWords(55),
          events: [],
          achievements: [],
          submissionStatus: 'CHANGES_REQUESTED',
          adminRemarks: 'Please update the Year Highlights narrative.',
        },
      },
    });
    submissionService.fetchSubmissionLogs.mockResolvedValue({
      success: true,
      data: {
        logs: [
          {
            _id: 'log1',
            previousStatus: 'UNDER_REVIEW',
            newStatus: 'CHANGES_REQUESTED',
            remarks: 'Please update the Year Highlights narrative.',
            createdAt: '2026-06-14T11:00:00.000Z',
            adminId: { inChargeName: 'Chief Editor', designation: 'Dean' },
          },
        ],
      },
    });

    render(
      <MemoryRouter initialEntries={['/user/submissions/sub333']}>
        <AuthProvider initialUser={MOCK_USER}>
          <Routes>
            <Route path="/user/submissions/:id" element={<SubmissionDetailPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );

    const remarksBox = await screen.findByTestId('changes-requested-remarks');
    expect(remarksBox).toHaveTextContent('Please update the Year Highlights narrative.');
    expect(screen.getByRole('link', { name: /Update & Resubmit/i })).toHaveAttribute(
      'href',
      '/user/submissions/sub333/edit',
    );
    const historyCard = await screen.findByTestId('review-history-card');
    expect(historyCard).toHaveTextContent('Reviewed by Chief Editor (Dean)');
  });
});
