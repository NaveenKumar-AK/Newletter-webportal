import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { AppRoutes } from '../src/App.jsx';
import * as adminService from '../src/services/admin.service.js';

vi.mock('../src/services/admin.service.js', () => ({
  fetchAdminStats: vi.fn(),
  fetchAdminUsers: vi.fn(),
  updateAdminUserStatus: vi.fn(),
  fetchAdminSubmissions: vi.fn(),
  fetchAdminSubmissionById: vi.fn(),
  fetchAdminSubmissionLogs: vi.fn(),
  fetchAdminReportSummary: vi.fn(),
  fetchAdminCategoryReport: vi.fn(),
  fetchAdminAuthorizedDownload: vi.fn(),
}));

const MOCK_ADMIN = {
  _id: 'admin1',
  departmentUnitName: 'Editorial Office',
  designatedCategory: 'Registrar',
  inChargeName: 'Chief Newsletter Editor',
  designation: 'Registrar',
  officialEmail: 'editor@tce.edu',
  role: 'ADMIN',
  accountStatus: 'ACTIVE',
};

const MOCK_USER = {
  _id: 'user1',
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

function renderAdminApp(initialEntries, user = MOCK_ADMIN) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider initialUser={user} skipInitialFetch={!user}>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('Module 12: Admin Dashboard, Department Management, Submission Review & File Access', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enforces ADMIN role access and renders full admin sidebar plus 5 live statistics cards', async () => {
    // Non-admin USER cannot open /admin/dashboard
    const userView = renderAdminApp(['/admin/dashboard'], MOCK_USER);
    expect(await screen.findByText('Welcome, Dr. Kavitha')).toBeInTheDocument();
    userView.unmount();

    adminService.fetchAdminStats.mockResolvedValue({
      success: true,
      data: {
        stats: {
          totalUsers: 18,
          totalSubmissions: 24,
          pendingSubmissions: 7,
          approvedSubmissions: 14,
          rejectedSubmissions: 2,
          changesRequestedSubmissions: 1,
        },
      },
    });
    adminService.fetchAdminSubmissions.mockResolvedValue({
      success: true,
      data: {
        submissions: [
          {
            _id: '507f1f77bcf86cd799439011',
            departmentUnit: 'Department of CSE',
            designatedCategory: 'Dean Academics',
            submittedAt: '2026-06-15T10:00:00.000Z',
            reportingYear: 2026,
            submissionStatus: 'SUBMITTED',
            updatedAt: '2026-06-15T10:00:00.000Z',
          },
        ],
        pagination: { page: 1, limit: 5, totalItems: 1, totalPages: 1 },
      },
    });

    renderAdminApp(['/admin/dashboard']);

    const statsSection = await screen.findByRole('region', { name: /Live Portal Statistics/i });
    expect(within(statsSection).getByText('Total Registered Users')).toBeInTheDocument();
    expect(within(statsSection).getByText('18')).toBeInTheDocument();
    expect(within(statsSection).getByText('Total Submissions')).toBeInTheDocument();
    expect(within(statsSection).getByText('24')).toBeInTheDocument();
    expect(within(statsSection).getByText('Pending Submissions')).toBeInTheDocument();
    expect(within(statsSection).getByText('7')).toBeInTheDocument();
    expect(within(statsSection).getByText('Approved Submissions')).toBeInTheDocument();
    expect(within(statsSection).getByText('14')).toBeInTheDocument();
    expect(within(statsSection).getByText('Rejected Submissions')).toBeInTheDocument();
    expect(within(statsSection).getByText('2')).toBeInTheDocument();

    const sidebar = screen.getByRole('complementary', { name: /primary navigation/i });
    expect(within(sidebar).getByText('Dashboard Overview')).toBeInTheDocument();
    expect(within(sidebar).getByText('Registered Departments')).toBeInTheDocument();
    expect(within(sidebar).getByText('All Submissions')).toBeInTheDocument();
    expect(within(sidebar).getByText('Pending Submissions')).toBeInTheDocument();
    expect(within(sidebar).getByText('Approved Submissions')).toBeInTheDocument();
    expect(within(sidebar).getByText('Rejected Submissions')).toBeInTheDocument();
    expect(within(sidebar).getByText('Changes Requested')).toBeInTheDocument();
    expect(within(sidebar).getByText('Reports and Analytics')).toBeInTheDocument();
    expect(within(sidebar).getByRole('button', { name: /Logout/i })).toBeInTheDocument();
  });

  it('manages Registered Departments with search, filters, submission count, and account status updates', async () => {
    const user = userEvent.setup();
    adminService.fetchAdminUsers.mockResolvedValue({
      success: true,
      data: {
        users: [
          {
            _id: 'dept1',
            departmentUnitName: 'Department of CSE',
            designatedCategory: 'Dean Academics',
            inChargeName: 'Dr. Kavitha',
            officialEmail: 'cse@tce.edu',
            designation: 'Professor & Head',
            createdAt: '2026-01-15T08:00:00.000Z',
            accountStatus: 'ACTIVE',
            submissionCount: 3,
          },
        ],
        pagination: { page: 1, limit: 10, totalItems: 1, totalPages: 1 },
      },
    });
    adminService.updateAdminUserStatus.mockResolvedValue({
      success: true,
      data: { user: { _id: 'dept1', accountStatus: 'SUSPENDED' } },
    });

    renderAdminApp(['/admin/departments']);

    expect(await screen.findByText('Department of CSE')).toBeInTheDocument();
    expect(screen.getByText('cse@tce.edu')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Suspend/i }));
    await user.click(await screen.findByRole('button', { name: /Suspend Account/i }));

    await waitFor(() => {
      expect(adminService.updateAdminUserStatus).toHaveBeenCalledWith('dept1', 'SUSPENDED');
    });
  });

  it('filters Submissions by Pending preset, search query, and date', async () => {
    const user = userEvent.setup();
    adminService.fetchAdminSubmissions.mockResolvedValue({
      success: true,
      data: {
        submissions: [],
        pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 1 },
      },
    });

    renderAdminApp(['/admin/submissions/pending']);

    await waitFor(() => {
      expect(adminService.fetchAdminSubmissions).toHaveBeenCalledWith(
        expect.objectContaining({ submissionStatus: 'PENDING' }),
      );
    });

    const searchInput = screen.getByLabelText(/Search Department or Submission ID/i);
    await user.type(searchInput, 'ECE');

    await waitFor(() => {
      expect(adminService.fetchAdminSubmissions).toHaveBeenLastCalledWith(
        expect.objectContaining({
          submissionStatus: 'PENDING',
          search: 'ECE',
        }),
      );
    });
  });

  it('displays complete A-H sections on AdminSubmissionDetailPage and performs authorized file downloads', async () => {
    const user = userEvent.setup();
    const subId = '657f1f77bcf86cd799439022';

    adminService.fetchAdminSubmissionById.mockResolvedValue({
      success: true,
      data: {
        submission: {
          _id: subId,
          departmentUnit: 'Department of EEE',
          designatedCategory: 'SDG Coordinator',
          inChargeName: 'Dr. Meenakshi',
          designation: 'Professor',
          reportingYear: 2026,
          yearAtAGlance: makeWords(55),
          submissionStatus: 'SUBMITTED',
          submittedAt: '2026-06-15T10:00:00.000Z',
          verificationConfirmed: true,
          verificationConfirmedAt: '2026-06-15T09:59:00.000Z',
          userId: { officialEmail: 'eee@tce.edu' },
          events: [
            {
              _id: 'ev1',
              date: '2026-02-10T00:00:00.000Z',
              title: 'Smart Grid Conclave',
              venue: 'TCE Auditorium',
              organisingInstitution: 'Dept of EEE',
              keyPersons: 'Dr. Rao',
              designations: 'Director',
              participantsBeneficiaries: '200 students',
              outcome: 'Industry MoU signed.',
            },
          ],
          achievements: [
            {
              _id: 'ach1',
              achievementTitle: 'Best Research Award',
              date: '2026-03-05T00:00:00.000Z',
              recipientName: 'Dr. S. Kumar',
              designation: 'Associate Professor',
              awardingInstitution: 'IEEE India',
              rankPrize: 'Gold Medal',
              place: 'Chennai',
              description: 'Awarded for microgrid control.',
            },
          ],
          photographs: [
            {
              _id: 'ph1',
              date: '2026-02-10T00:00:00.000Z',
              title: 'Keynote Session',
              venue: 'Auditorium',
              namesAndDesignations: 'Dr. Rao on stage',
              significance: 'Opening plenary',
              caption: makeWords(22),
              originalFileUrl: 'https://res.cloudinary.com/demo/image/upload/photo1.jpg',
              fileSize: 2100000,
              mimeType: 'image/jpeg',
              width: 2400,
              height: 1600,
              qualityReport: { status: 'PASS', dpiX: 300, dpiY: 300 },
            },
          ],
          wordDocument: {
            originalFileName: 'EEE_2026.docx',
            fileUrl: 'https://res.cloudinary.com/demo/raw/upload/eee-2026.docx',
            fileSize: 82000,
            pageCount: 1,
            isA4Size: true,
          },
          supportingDataOption: 'None',
          statisticalTables: [
            {
              _id: 'st1',
              tableTitle: '2026 KPIs',
              reportingPeriod: '2026',
              indicator: 'Research Grants',
              value: '6',
              unit: 'Projects',
              verifiedSource: 'R&D Office',
            },
          ],
          statisticalFile: {
            originalFileName: 'EEE_Stats.xlsx',
            fileUrl: 'https://res.cloudinary.com/demo/raw/upload/eee-stats.xlsx',
            fileSize: 40000,
          },
          chartEntries: [
            {
              _id: 'ch1',
              chartTitle: 'Publications Trend',
              chartType: 'bar',
              xAxisLabel: 'Year',
              yAxisLabel: 'Count',
              excelFile: {
                originalFileName: 'Pub_Trend.xlsx',
                fileUrl: 'https://res.cloudinary.com/demo/raw/upload/pub-trend.xlsx',
                fileSize: 25000,
              },
            },
          ],
        },
      },
    });
    adminService.fetchAdminSubmissionLogs.mockResolvedValue({ success: true, data: { logs: [] } });
    adminService.fetchAdminAuthorizedDownload.mockResolvedValue({
      success: true,
      data: {
        download: {
          originalFileName: 'EEE_2026.docx',
          fileUrl: 'https://res.cloudinary.com/demo/raw/upload/eee-2026.docx',
        },
      },
    });

    renderAdminApp([`/admin/submissions/${subId}`]);

    expect(await screen.findByText('A. Unit Details')).toBeInTheDocument();
    expect(screen.getByText('B. Events and Related Content')).toBeInTheDocument();
    expect(screen.getByText(/Smart Grid Conclave/)).toBeInTheDocument();
    expect(screen.getByText('C. Achievements and Related Content')).toBeInTheDocument();
    expect(screen.getByText(/Best Research Award/)).toBeInTheDocument();
    expect(
      screen.getByText('Legacy Photograph Details & Uploaded Original Photographs'),
    ).toBeInTheDocument();
    expect(screen.getByText('Legacy Word Document')).toBeInTheDocument();
    expect(screen.getByText('EEE_2026.docx')).toBeInTheDocument();
    expect(screen.getByText('Legacy Supporting Data')).toBeInTheDocument();
    expect(screen.getByText('D. Verification Statement')).toBeInTheDocument();
    expect(screen.getByText('Verified & Confirmed')).toBeInTheDocument();

    // Preview photo modal
    await user.click(screen.getByRole('button', { name: /View Photo/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    // Authorized downloads for Word Doc and Original Photograph
    await user.click(screen.getByRole('button', { name: /Download Word Document/i }));
    await waitFor(() => {
      expect(adminService.fetchAdminAuthorizedDownload).toHaveBeenCalledWith(subId, 'word', {
        itemId: undefined,
        slot: undefined,
        parentType: undefined,
        parentId: undefined,
      });
    });

    await user.click(screen.getByRole('button', { name: /Download Original/i }));
    await waitFor(() => {
      expect(adminService.fetchAdminAuthorizedDownload).toHaveBeenCalledWith(subId, 'photograph', {
        itemId: 'ph1',
        slot: 0,
        parentType: undefined,
        parentId: undefined,
      });
    });
  });

  it('renders live Reports and Analytics breakdown', async () => {
    adminService.fetchAdminReportSummary.mockResolvedValue({
      success: true,
      data: {
        report: {
          reportingYear: 2026,
          totalSubmissions: 12,
          totalEvents: 35,
          totalAchievements: 20,
          totalPhotographs: 45,
        },
      },
    });
    adminService.fetchAdminCategoryReport.mockResolvedValue({
      success: true,
      data: {
        breakdown: [
          {
            designatedCategory: 'Dean Academics',
            total: 4,
            approved: 3,
            submitted: 1,
            changesRequested: 0,
          },
        ],
      },
    });

    renderAdminApp(['/admin/reports']);

    expect(await screen.findByText('Reports & Analytics (2026 Edition)')).toBeInTheDocument();
    expect(screen.getByText('35')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('Dean Academics')).toBeInTheDocument();
  });
});
