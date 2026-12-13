import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { SectorSubmissionDetailPage } from '../src/pages/sector/SectorSubmissionDetailPage.jsx';
import * as sectorService from '../src/services/sector.service.js';
import * as submissionService from '../src/services/submission.service.js';

vi.mock('../src/services/sector.service.js', () => ({
  fetchSectorSubmission: vi.fn(),
  fetchSectorSubmissionVersions: vi.fn(),
  submitSectorReviewAction: vi.fn(),
  updateSectorSubItem: vi.fn(),
  updateSectorSubmission: vi.fn(),
}));

vi.mock('../src/services/submission.service.js', () => ({
  fetchSubmissionLogs: vi.fn(),
}));

const sectorAdmin = {
  _id: 'sector1',
  departmentUnitName: 'Dean Academics',
  designatedCategory: 'Dean Academics',
  inChargeName: 'Sector Reviewer',
  designation: 'Sector Administrator',
  officialEmail: 'sector@tce.edu',
  role: 'SECTOR_ADMIN',
  accountStatus: 'ACTIVE',
};

const submission = {
  _id: 'submission1',
  title: 'CSE Annual Newsletter',
  description: 'Department highlights for the year.',
  departmentUnit: 'Department of CSE',
  designatedCategory: 'Dean Academics',
  reportingYear: 2026,
  submissionStatus: 'UNDER_SECTOR_REVIEW',
  submittedAt: '2026-03-10T10:00:00.000Z',
  events: [
    {
      _id: 'event1',
      date: '2026-03-10T00:00:00.000Z',
      title: 'Industry symposium',
      venue: 'Main Auditorium',
      organisingInstitution: 'Department of CSE',
      keyPersons: 'Faculty team',
      designations: 'Professors',
      participantsBeneficiaries: '150 students',
      outcome: 'Successful event.',
    },
  ],
  achievements: [],
  photographs: [],
};

describe('Sector review content editing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sectorService.fetchSectorSubmission.mockResolvedValue({
      success: true,
      data: { submission },
    });
    sectorService.fetchSectorSubmissionVersions.mockResolvedValue({
      success: true,
      data: { versions: [] },
    });
    sectorService.updateSectorSubItem.mockResolvedValue({ success: true });
    submissionService.fetchSubmissionLogs.mockResolvedValue({
      success: true,
      data: { logs: [] },
    });
  });

  it('lets the assigned sector reviewer edit an event and saves it through the scoped API', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/sector/submissions/submission1']}>
        <AuthProvider initialUser={sectorAdmin}>
          <Routes>
            <Route
              path="/sector/submissions/:id"
              element={<SectorSubmissionDetailPage />}
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );

    const title = await screen.findByLabelText('Event title');
    await user.clear(title);
    await user.type(title, 'Sector-reviewed symposium');
    await user.click(screen.getByRole('button', { name: 'Save Event Changes' }));

    await waitFor(() => {
      expect(sectorService.updateSectorSubItem).toHaveBeenCalledWith(
        'submission1',
        'events',
        'event1',
        expect.objectContaining({ title: 'Sector-reviewed symposium' }),
      );
    });
  });
});
