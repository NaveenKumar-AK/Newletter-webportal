import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { SectorAdminDashboardPage } from '../src/pages/sector/SectorAdminDashboardPage.jsx';
import * as sectorService from '../src/services/sector.service.js';

vi.mock('../src/services/sector.service.js', () => ({
  fetchSectorStats: vi.fn(),
  fetchSectorSubmissions: vi.fn(),
}));

const sectorAdmin = {
  _id: 'sector1',
  designatedCategory: 'Dean Academics',
  role: 'SECTOR_ADMIN',
};

describe('Sector administrator dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sectorService.fetchSectorStats.mockResolvedValue({
      data: { stats: { awaitingVerification: 1 } },
    });
    sectorService.fetchSectorSubmissions.mockImplementation(({ status } = {}) =>
      Promise.resolve({
        data: {
          pagination: { totalPages: 1 },
          submissions: status
            ? [{
                _id: 'submission1',
                title: 'CSE Annual Newsletter',
                departmentUnit: 'Department of CSE',
                designatedCategory: 'Dean Academics',
                submissionStatus: 'PENDING_SECTOR_VERIFICATION',
                submittedAt: '2026-03-10T10:00:00.000Z',
                userId: { inChargeName: 'Unit Representative' },
              }]
            : [],
        },
      }),
    );
  });

  it('lists pending newsletters with submitter and links to the review page', async () => {
    render(
      <MemoryRouter>
        <AuthProvider initialUser={sectorAdmin}>
          <SectorAdminDashboardPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Pending Verification')).toBeInTheDocument();
    expect(screen.getByText('CSE Annual Newsletter')).toBeInTheDocument();
    expect(screen.getByText('Unit Representative')).toBeInTheDocument();
    expect(screen.getAllByText('Dean Academics')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Review' })).toHaveAttribute(
      'href',
      '/sector/submissions/submission1',
    );
    expect(sectorService.fetchSectorSubmissions).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'PENDING_SECTOR_VERIFICATION' }),
    );
  });
});
