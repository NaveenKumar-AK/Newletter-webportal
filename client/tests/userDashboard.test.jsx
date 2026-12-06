import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { AppRoutes } from '../src/App.jsx';
import * as submissionService from '../src/services/submission.service.js';
import * as userService from '../src/services/user.service.js';

vi.mock('../src/services/submission.service.js', () => ({
  fetchMySubmissionStats: vi.fn(),
  fetchMySubmissions: vi.fn(),
  fetchSubmissionById: vi.fn(),
  createSubmissionDraft: vi.fn(),
  updateSubmissionDraft: vi.fn(),
}));

vi.mock('../src/services/user.service.js', () => ({
  fetchUserProfile: vi.fn(),
  updateUserProfile: vi.fn(),
}));

const MOCK_USER = {
  _id: 'u1',
  departmentUnitName: 'Department of CSE',
  designatedCategory: 'Dean Academics',
  inChargeName: 'Dr. S. Karthikeyan',
  designation: 'Professor',
  officialEmail: 'cse@tce.edu',
  role: 'USER',
  accountStatus: 'ACTIVE',
};

describe('Module 06: Authenticated User Dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders header user details, 5 statistic cards, progress tracker including REJECTED, and paginated table', async () => {
    submissionService.fetchMySubmissionStats.mockResolvedValue({
      success: true,
      data: {
        stats: {
          totalSubmissions: 6,
          draftSubmissions: 1,
          pendingReview: 2,
          approvedSubmissions: 1,
          changesRequested: 1,
          rejectedSubmissions: 1,
        },
      },
    });

    submissionService.fetchMySubmissions.mockResolvedValue({
      success: true,
      data: {
        submissions: [
          {
            _id: '660000000000000000000001',
            departmentUnit: 'Department of CSE',
            designatedCategory: 'Dean Academics',
            reportingYear: 2026,
            submissionStatus: 'DRAFT',
            submittedAt: null,
            updatedAt: '2026-06-01T10:00:00.000Z',
          },
          {
            _id: '660000000000000000000002',
            departmentUnit: 'Department of CSE',
            designatedCategory: 'Dean Academics',
            reportingYear: 2026,
            submissionStatus: 'CHANGES_REQUESTED',
            submittedAt: '2026-05-20T10:00:00.000Z',
            updatedAt: '2026-05-22T10:00:00.000Z',
          },
          {
            _id: '660000000000000000000003',
            departmentUnit: 'Department of CSE',
            designatedCategory: 'Dean Academics',
            reportingYear: 2026,
            submissionStatus: 'REJECTED',
            adminRemarks: 'Duplicate entry from previous cycle.',
            submittedAt: '2026-05-10T10:00:00.000Z',
            updatedAt: '2026-05-11T10:00:00.000Z',
          },
        ],
        pagination: { page: 1, limit: 5, totalItems: 6, totalPages: 2 },
      },
    });

    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/user/dashboard']}>
        <AuthProvider initialUser={MOCK_USER}>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Welcome, Dr. S. Karthikeyan')).toBeInTheDocument();

    const statsSection = screen.getByLabelText('Dashboard Statistics');
    expect(within(statsSection).getByText('Total Submissions')).toBeInTheDocument();
    expect(within(statsSection).getByText('Draft Submissions')).toBeInTheDocument();
    expect(within(statsSection).getByText('Pending Review')).toBeInTheDocument();
    expect(within(statsSection).getByText('Approved Submissions')).toBeInTheDocument();
    expect(within(statsSection).getByText('Changes Requested')).toBeInTheDocument();
    expect(within(statsSection).getByText('6')).toBeInTheDocument();

    // Separate rejected display with remarks
    expect(screen.getByText('Submission Rejected')).toBeInTheDocument();
    expect(screen.getByText('Duplicate entry from previous cycle.')).toBeInTheDocument();

    // Table action buttons
    expect(screen.getAllByRole('button', { name: /continue draft/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /^edit$/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /^view$/i }).length).toBeGreaterThan(0);

    // Pagination triggers page 2 fetch
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => {
      expect(submissionService.fetchMySubmissions).toHaveBeenCalledWith({ page: 2, limit: 5 });
    });
  });

  it('displays empty state when user has no submissions and error banner with retry on failure', async () => {
    submissionService.fetchMySubmissionStats.mockRejectedValueOnce({
      normalizedMessage: 'Server unavailable',
    });
    submissionService.fetchMySubmissions.mockRejectedValueOnce({
      normalizedMessage: 'Server unavailable',
    });

    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/user/dashboard']}>
        <AuthProvider initialUser={MOCK_USER}>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Failed to load dashboard data')).toBeInTheDocument();

    submissionService.fetchMySubmissionStats.mockResolvedValueOnce({
      success: true,
      data: {
        stats: {
          totalSubmissions: 0,
          draftSubmissions: 0,
          pendingReview: 0,
          approvedSubmissions: 0,
          changesRequested: 0,
          rejectedSubmissions: 0,
        },
      },
    });
    submissionService.fetchMySubmissions.mockResolvedValueOnce({
      success: true,
      data: {
        submissions: [],
        pagination: { page: 1, limit: 5, totalItems: 0, totalPages: 1 },
      },
    });

    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('No submissions created yet')).toBeInTheDocument();
  });

  it('supports sidebar navigation to New Submission and Profile pages', async () => {
    submissionService.fetchMySubmissionStats.mockResolvedValue({
      success: true,
      data: {
        stats: {
          totalSubmissions: 0,
          draftSubmissions: 0,
          pendingReview: 0,
          approvedSubmissions: 0,
          changesRequested: 0,
          rejectedSubmissions: 0,
        },
      },
    });
    submissionService.fetchMySubmissions.mockResolvedValue({
      success: true,
      data: {
        submissions: [],
        pagination: { page: 1, limit: 5, totalItems: 0, totalPages: 1 },
      },
    });
    userService.updateUserProfile.mockResolvedValue({ success: true });

    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/user/dashboard']}>
        <AuthProvider initialUser={MOCK_USER}>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByText('Welcome, Dr. S. Karthikeyan');

    // Quick action -> Edit Profile
    await user.click(screen.getByRole('button', { name: /edit profile/i }));
    expect(screen.getByText('Unit & Coordinator Profile')).toBeInTheDocument();

    // Sidebar link -> New Submission
    const sidebar = screen.getByRole('complementary', { name: /primary navigation/i });
    await user.click(within(sidebar).getByRole('link', { name: /new submission/i }));
    expect(screen.getByText('Section 1: Unit Details')).toBeInTheDocument();
  });
});
