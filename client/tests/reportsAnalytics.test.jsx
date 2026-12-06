import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { AdminReportsPage } from '../src/pages/admin/AdminReportsPage.jsx';
import * as adminService from '../src/services/admin.service.js';

vi.mock('../src/services/admin.service.js', () => ({
  fetchAdminReportSummary: vi.fn(),
  fetchAdminCategoryReport: vi.fn(),
  fetchAdminAnalytics: vi.fn(),
  fetchAdminNewsletterSummary: vi.fn(),
  downloadAdminReportExport: vi.fn(),
}));

const MOCK_ADMIN = {
  _id: 'admin1',
  departmentUnitName: 'Editorial Office',
  designatedCategory: 'Registrar',
  inChargeName: 'Chief Editor',
  designation: 'Registrar',
  officialEmail: 'editor@tce.edu',
  role: 'ADMIN',
  accountStatus: 'ACTIVE',
};

describe('Module 14: Reports, Visual Charts, Filters & Multi-Format Exports UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.URL.createObjectURL = vi.fn(() => 'blob:mock-report-url');
    window.URL.revokeObjectURL = vi.fn();

    adminService.fetchAdminReportSummary.mockResolvedValue({
      success: true,
      data: {
        report: {
          reportingYear: 2026,
          totalSubmissions: 10,
          approvedSubmissions: 6,
          pendingSubmissions: 2,
          changesRequestedSubmissions: 1,
          rejectedSubmissions: 1,
          completionPercentage: 60,
          totalEvents: 15,
          totalAchievements: 9,
          totalPhotographs: 18,
        },
      },
    });
    adminService.fetchAdminCategoryReport.mockResolvedValue({
      success: true,
      data: {
        breakdown: [
          {
            designatedCategory: 'Dean Academics',
            total: 5,
            approved: 4,
            submitted: 1,
            changesRequested: 0,
          },
        ],
      },
    });
    adminService.fetchAdminAnalytics.mockResolvedValue({
      success: true,
      data: {
        summary: {
          reportingYear: 2026,
          totalSubmissions: 10,
          approvedSubmissions: 6,
          pendingSubmissions: 2,
          changesRequestedSubmissions: 1,
          rejectedSubmissions: 1,
          completionPercentage: 60,
          totalEvents: 15,
          totalAchievements: 9,
          totalPhotographs: 18,
        },
        departmentStats: [
          {
            departmentUnit: 'Department of CSE',
            designatedCategory: 'Dean Academics',
            total: 5,
            approved: 4,
            pending: 1,
            changesRequested: 0,
            rejected: 0,
            completionPercentage: 80,
          },
        ],
        submissionTrends: [
          { period: '2026-05', label: 'May 2026', totalCount: 4, approvedCount: 3 },
          { period: '2026-06', label: 'Jun 2026', totalCount: 6, approvedCount: 3 },
        ],
        statusDistribution: [
          { status: 'APPROVED', label: 'Approved', count: 6, percentage: 60, color: '#0F766E' },
          { status: 'PENDING', label: 'Pending Review', count: 2, percentage: 20, color: '#D6A84F' },
          { status: 'REJECTED', label: 'Rejected', count: 1, percentage: 10, color: '#E11D48' },
          { status: 'CHANGES_REQUESTED', label: 'Changes Requested', count: 1, percentage: 10, color: '#F59E0B' },
        ],
      },
    });
    adminService.fetchAdminNewsletterSummary.mockResolvedValue({
      success: true,
      data: {
        approvedCount: 1,
        items: [
          {
            submissionId: 'sub-app-1',
            departmentUnit: 'Department of CSE',
            designatedCategory: 'Dean Academics',
            inChargeName: 'Dr. Kavitha',
            designation: 'Professor',
            reportingYear: 2026,
            reviewedAt: '2026-06-15T10:00:00.000Z',
            yearAtAGlance: 'CSE achieved major funded grants and hackathon wins in 2026.',
            events: [{ title: 'AI Symposium', venue: 'TCE Hall' }],
            achievements: [
              {
                achievementTitle: 'SIH National Winner',
                recipientName: 'Team Nova',
                rankPrize: '1st Prize',
              },
            ],
            photographs: [
              { title: 'Symposium Inauguration', width: 2400, height: 1600, qualityStatus: 'PASS' },
            ],
            statisticalIndicators: [
              {
                indicator: 'Publications / Patents',
                value: '42',
                unit: 'Papers',
                reportingPeriod: 'Jan-Dec 2026',
                verifiedSource: 'IQAC Cell',
                hasMissingFields: false,
              },
              {
                indicator: 'Research Grants',
                value: 'Missing',
                unit: 'Lakhs',
                reportingPeriod: 'Jan-Dec 2026',
                verifiedSource: 'Unverified',
                hasMissingFields: true,
              },
            ],
          },
        ],
      },
    });
    adminService.downloadAdminReportExport.mockResolvedValue(new Blob(['ok']));
  });

  it('renders KPI cards, Bar/Line/Doughnut visual charts, and Approved Newsletter Content Summary with data integrity markers', async () => {
    render(
      <MemoryRouter>
        <AuthProvider initialUser={MOCK_ADMIN}>
          <AdminReportsPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('60%')).toBeInTheDocument();
    expect(screen.getByTestId('department-bar-chart')).toBeInTheDocument();
    expect(screen.getByTestId('status-doughnut-chart')).toBeInTheDocument();
    expect(screen.getByTestId('submission-trends-line-chart')).toBeInTheDocument();

    const consolidated = await screen.findByTestId('consolidated-newsletter-summary');
    expect(within(consolidated).getByText('AI Symposium')).toBeInTheDocument();
    expect(within(consolidated).getByText(/SIH National Winner/i)).toBeInTheDocument();
    expect(within(consolidated).getByText('IQAC Cell')).toBeInTheDocument();
    expect(within(consolidated).getByText('Missing')).toBeInTheDocument();
    expect(within(consolidated).getByText('Unverified')).toBeInTheDocument();
  });

  it('applies department/status/period filters and downloads Excel, CSV, and PDF exports', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <AuthProvider initialUser={MOCK_ADMIN}>
          <AdminReportsPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByTestId('consolidated-newsletter-summary');

    await user.type(screen.getByLabelText(/^Department$/i), 'CSE');
    await user.selectOptions(screen.getByLabelText(/^Submission Status$/i), 'APPROVED');

    await waitFor(() => {
      expect(adminService.fetchAdminAnalytics).toHaveBeenLastCalledWith(
        expect.objectContaining({
          department: 'CSE',
          submissionStatus: 'APPROVED',
          reportingYear: '2026',
        }),
      );
    });

    await user.click(screen.getByRole('button', { name: /Export Excel/i }));
    await user.click(screen.getByRole('button', { name: /Export CSV/i }));
    await user.click(screen.getByRole('button', { name: /Export PDF/i }));

    await waitFor(() => {
      expect(adminService.downloadAdminReportExport).toHaveBeenCalledWith(
        'excel',
        expect.objectContaining({ department: 'CSE', submissionStatus: 'APPROVED' }),
      );
      expect(adminService.downloadAdminReportExport).toHaveBeenCalledWith(
        'csv',
        expect.objectContaining({ department: 'CSE', submissionStatus: 'APPROVED' }),
      );
      expect(adminService.downloadAdminReportExport).toHaveBeenCalledWith(
        'pdf',
        expect.objectContaining({ department: 'CSE', submissionStatus: 'APPROVED' }),
      );
    });
  });
});
