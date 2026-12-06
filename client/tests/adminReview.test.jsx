import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { AdminSubmissionDetailPage } from '../src/pages/admin/AdminSubmissionDetailPage.jsx';
import { UserDashboardPage } from '../src/pages/user/UserDashboardPage.jsx';
import * as adminService from '../src/services/admin.service.js';
import * as submissionService from '../src/services/submission.service.js';
import * as userService from '../src/services/user.service.js';

vi.mock('../src/services/admin.service.js', () => ({
  fetchAdminSubmissionById: vi.fn(),
  fetchAdminSubmissionLogs: vi.fn(),
  fetchAdminAuthorizedDownload: vi.fn(),
  submitAdminReviewDecision: vi.fn(),
}));

vi.mock('../src/services/submission.service.js', () => ({
  fetchMySubmissionStats: vi.fn(),
  fetchMySubmissions: vi.fn(),
}));

vi.mock('../src/services/user.service.js', () => ({
  fetchUserNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}));

const MOCK_ADMIN = {
  _id: 'admin1',
  departmentUnitName: 'Editorial Office',
  designatedCategory: 'Registrar',
  inChargeName: 'Chief Editor',
  designation: 'Registrar',
  officialEmail: 'admin@tce.edu',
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

function buildSubmittedRecord(overrides = {}) {
  return {
    _id: 'sub13',
    departmentUnit: 'Department of CSE',
    designatedCategory: 'Dean Academics',
    inChargeName: 'Dr. Kavitha',
    designation: 'Professor',
    reportingYear: 2026,
    yearAtAGlance: makeWords(55),
    submissionStatus: 'SUBMITTED',
    submittedAt: '2026-06-15T10:00:00.000Z',
    verificationConfirmed: true,
    verificationConfirmedAt: '2026-06-15T09:59:00.000Z',
    events: [],
    achievements: [],
    photographs: [],
    wordDocument: {
      originalFileName: 'CSE_2026.docx',
      fileUrl: 'https://res.cloudinary.com/demo/raw/upload/cse-2026.docx',
      publicId: 'tce/cse-2026.docx',
      fileSize: 80000,
      pageCount: 1,
      isA4Size: true,
    },
    supportingDataOption: 'None',
    ...overrides,
  };
}

function renderAdminDetail() {
  return render(
    <MemoryRouter initialEntries={['/admin/submissions/sub13']}>
      <AuthProvider initialUser={MOCK_ADMIN}>
        <Routes>
          <Route path="/admin/submissions/:id" element={<AdminSubmissionDetailPage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('Module 13: Admin Review Decisions, Validation Summary & Dashboard Notifications UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays validation results and performs Approve action with confirmation & ReviewLog update', async () => {
    const user = userEvent.setup();
    const baseSub = buildSubmittedRecord();

    adminService.fetchAdminSubmissionById.mockResolvedValue({
      success: true,
      data: {
        submission: baseSub,
        validationSummary: {
          sections: {
            unitDetails: true,
            events: true,
            achievements: true,
            photographs: true,
            document: true,
            verification: true,
          },
          allValid: true,
        },
      },
    });
    adminService.fetchAdminSubmissionLogs.mockResolvedValue({
      success: true,
      data: { logs: [] },
    });
    adminService.submitAdminReviewDecision.mockResolvedValue({
      success: true,
      data: {
        submission: { ...baseSub, submissionStatus: 'APPROVED' },
        reviewLog: {
          _id: 'log1',
          previousStatus: 'SUBMITTED',
          newStatus: 'APPROVED',
          remarks: '',
          timestamp: '2026-06-15T11:00:00.000Z',
          adminId: { inChargeName: 'Chief Editor', designation: 'Registrar' },
        },
      },
    });

    renderAdminDetail();

    expect(await screen.findByTestId('admin-validation-results')).toBeInTheDocument();
    expect(screen.getByText('All Checks Passed')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Approve$/i }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Confirm Approval/i }));

    await waitFor(() => {
      expect(adminService.submitAdminReviewDecision).toHaveBeenCalledWith('sub13', {
        newStatus: 'APPROVED',
        remarks: '',
      });
    });

    const history = await screen.findByTestId('admin-review-history');
    expect(history).toHaveTextContent('Reviewed by Chief Editor (Registrar)');
    expect(screen.getByText(/Current Status: APPROVED/i)).toBeInTheDocument();
  });

  it('requires non-empty remarks when Rejecting or Requesting Corrections', async () => {
    const user = userEvent.setup();
    const baseSub = buildSubmittedRecord();

    adminService.fetchAdminSubmissionById.mockResolvedValue({
      success: true,
      data: { submission: baseSub },
    });
    adminService.fetchAdminSubmissionLogs.mockResolvedValue({
      success: true,
      data: { logs: [] },
    });
    adminService.submitAdminReviewDecision.mockResolvedValue({
      success: true,
      data: {
        submission: {
          ...baseSub,
          submissionStatus: 'CHANGES_REQUESTED',
          adminRemarks: 'Attach signed statistics sheet.',
        },
        reviewLog: {
          _id: 'log2',
          previousStatus: 'SUBMITTED',
          newStatus: 'CHANGES_REQUESTED',
          remarks: 'Attach signed statistics sheet.',
          timestamp: '2026-06-15T11:30:00.000Z',
          adminId: { inChargeName: 'Chief Editor', designation: 'Registrar' },
        },
      },
    });

    renderAdminDetail();

    // Test Reject empty-remarks validation
    await user.click(await screen.findByRole('button', { name: /^Reject$/i }));
    await user.click(screen.getByRole('button', { name: /Confirm Rejection/i }));
    expect(
      screen.getByText('Please provide rejection remarks before rejecting this submission.'),
    ).toBeInTheDocument();
    expect(adminService.submitAdminReviewDecision).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /^Cancel$/i }));

    // Test Request Corrections with valid remarks
    await user.click(screen.getByRole('button', { name: /Request Corrections/i }));
    await user.click(screen.getByRole('button', { name: /Send Correction Request/i }));
    expect(
      screen.getByText('Please provide correction remarks describing the required updates.'),
    ).toBeInTheDocument();

    const textarea = screen.getByLabelText(/Correction Remarks/i);
    await user.type(textarea, 'Attach signed statistics sheet.');
    await user.click(screen.getByRole('button', { name: /Send Correction Request/i }));

    await waitFor(() => {
      expect(adminService.submitAdminReviewDecision).toHaveBeenCalledWith('sub13', {
        newStatus: 'CHANGES_REQUESTED',
        remarks: 'Attach signed statistics sheet.',
      });
    });
  });

  it('displays User Dashboard status notifications and reflects updated submission status', async () => {
    const user = userEvent.setup();

    submissionService.fetchMySubmissionStats.mockResolvedValue({
      success: true,
      data: {
        stats: {
          totalSubmissions: 1,
          draftSubmissions: 0,
          pendingReview: 0,
          approvedSubmissions: 1,
          changesRequested: 0,
        },
      },
    });
    submissionService.fetchMySubmissions.mockResolvedValue({
      success: true,
      data: {
        submissions: [
          {
            _id: 'sub13',
            departmentUnit: 'Department of CSE',
            designatedCategory: 'Dean Academics',
            reportingYear: 2026,
            submissionStatus: 'APPROVED',
            submittedAt: '2026-06-15T10:00:00.000Z',
            updatedAt: '2026-06-15T11:00:00.000Z',
          },
        ],
        pagination: { page: 1, limit: 5, totalItems: 1, totalPages: 1 },
      },
    });
    userService.fetchUserNotifications.mockResolvedValue({
      success: true,
      data: {
        unreadCount: 2,
        notifications: [
          {
            _id: 'n1',
            submissionId: 'sub13',
            type: 'APPROVED',
            title: 'Submission Approved',
            message: 'Congratulations! Your submission has been approved.',
            remarks: '',
            isRead: false,
            createdAt: '2026-06-15T11:00:00.000Z',
          },
          {
            _id: 'n2',
            submissionId: 'sub13',
            type: 'SUBMISSION_RECEIVED',
            title: 'Submission Received',
            message: 'Your submission has been received.',
            remarks: '',
            isRead: false,
            createdAt: '2026-06-15T10:00:00.000Z',
          },
        ],
      },
    });
    userService.markNotificationRead.mockResolvedValue({ success: true });

    render(
      <MemoryRouter initialEntries={['/user/dashboard']}>
        <AuthProvider initialUser={MOCK_USER}>
          <UserDashboardPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    const list = await screen.findByTestId('user-notifications-list');
    expect(within(list).getByText('Submission Approved')).toBeInTheDocument();
    expect(within(list).getByText('Submission Received')).toBeInTheDocument();
    expect(screen.getByText('2 Unread')).toBeInTheDocument();

    const markButtons = within(list).getAllByRole('button', { name: /Mark Read/i });
    await user.click(markButtons[0]);

    await waitFor(() => {
      expect(userService.markNotificationRead).toHaveBeenCalledWith('n1');
    });
    expect(screen.getByText('1 Unread')).toBeInTheDocument();
  });
});
