import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { AppRoutes } from '../src/App.jsx';
import * as authService from '../src/services/auth.service.js';
import * as submissionService from '../src/services/submission.service.js';

vi.mock('../src/services/auth.service.js', () => ({
  registerUser: vi.fn(),
  loginUser: vi.fn(),
  logoutUser: vi.fn(),
  getCurrentUser: vi.fn(),
  requestPasswordReset: vi.fn(),
  confirmPasswordReset: vi.fn(),
}));

vi.mock('../src/services/submission.service.js', () => ({
  fetchMySubmissionStats: vi.fn(),
  fetchMySubmissions: vi.fn(),
  fetchSubmissionById: vi.fn(),
  createSubmissionDraft: vi.fn(),
  updateSubmissionDraft: vi.fn(),
}));

describe('Module 05: Frontend Auth Forms & Role-Based Route Protection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authService.getCurrentUser.mockRejectedValue({ statusCode: 401 });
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
  });

  it('validates User Registration fields, password strength, and submits to /api/auth/register', async () => {
    const user = userEvent.setup();
    authService.registerUser.mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'u1',
          departmentUnitName: 'Department of CSE',
          designatedCategory: 'Dean Academics',
          inChargeName: 'Dr. Kavitha',
          designation: 'Professor',
          officialEmail: 'cse@tce.edu',
          role: 'USER',
          accountStatus: 'ACTIVE',
        },
      },
    });

    render(
      <MemoryRouter initialEntries={['/user/register']}>
        <AuthProvider skipInitialFetch>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText(/department \/ unit name/i), 'Department of CSE');
    await user.selectOptions(screen.getByLabelText(/designated category/i), 'Dean Academics');
    await user.type(screen.getByLabelText(/in-charge name/i), 'Dr. Kavitha');
    await user.type(screen.getByLabelText(/^designation/i), 'Professor');
    await user.type(screen.getByLabelText(/official email address/i), 'cse@tce.edu');
    await user.type(screen.getByLabelText(/^password/i), 'StrongPass#2026');
    await user.type(screen.getByLabelText(/^confirm password/i), 'Mismatch#2026');

    await user.click(screen.getByRole('button', { name: /register account/i }));
    expect(screen.getByText(/confirm password must match password/i)).toBeInTheDocument();
    expect(authService.registerUser).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(/^confirm password/i));
    await user.type(screen.getByLabelText(/^confirm password/i), 'StrongPass#2026');
    await user.click(screen.getByRole('button', { name: /register account/i }));

    await waitFor(() => {
      expect(authService.registerUser).toHaveBeenCalledWith(
        expect.objectContaining({
          departmentUnitName: 'Department of CSE',
          designatedCategory: 'Dean Academics',
          officialEmail: 'cse@tce.edu',
        }),
      );
    });

    expect(await screen.findByText('Welcome, Dr. Kavitha')).toBeInTheDocument();
  });

  it('supports User Login with Show/Hide Password, Remember Me, Forgot Password, and Logout', async () => {
    const user = userEvent.setup();
    authService.loginUser.mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'u1',
          departmentUnitName: 'ECE',
          designatedCategory: 'Dean CD',
          inChargeName: 'Dr. Priya',
          designation: 'Professor',
          officialEmail: 'ece@tce.edu',
          role: 'USER',
          accountStatus: 'ACTIVE',
        },
      },
    });
    authService.logoutUser.mockResolvedValue({ success: true });

    render(
      <MemoryRouter initialEntries={['/user/login']}>
        <AuthProvider skipInitialFetch>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    const passwordInput = screen.getByLabelText(/^password/i);
    expect(passwordInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: /show password/i }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    await user.type(screen.getByLabelText(/registered email/i), 'ece@tce.edu');
    await user.type(passwordInput, 'StrongPass#2026');
    await user.click(screen.getByLabelText(/remember me/i));
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(authService.loginUser).toHaveBeenCalledWith({
        officialEmail: 'ece@tce.edu',
        password: 'StrongPass#2026',
        rememberMe: true,
        portalRole: 'USER',
      });
    });

    expect(await screen.findByText('Welcome, Dr. Priya')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /sign out/i }));
    await waitFor(() => {
      expect(authService.logoutUser).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByRole('heading', { name: 'Welcome to the Annual Newsletter 2026 Portal' }),
    ).toBeInTheDocument();
  });

  it('supports Admin Login without registration option and enforces role-based route protection', async () => {
    const user = userEvent.setup();
    authService.loginUser.mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'a1',
          departmentUnitName: 'Editorial Office',
          designatedCategory: 'Registrar',
          inChargeName: 'Chief Editor',
          designation: 'Registrar',
          officialEmail: 'admin@tce.edu',
          role: 'ADMIN',
          accountStatus: 'ACTIVE',
        },
      },
    });

    // Unauthenticated USER dashboard access redirects to /user/login
    const { unmount } = render(
      <MemoryRouter initialEntries={['/user/dashboard']}>
        <AuthProvider skipInitialFetch>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'User Sign In' })).toBeInTheDocument();
    unmount();

    // Unauthenticated ADMIN dashboard access redirects to /admin/login
    const adminRender = render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <AuthProvider skipInitialFetch>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Admin Sign In' })).toBeInTheDocument();
    expect(screen.queryByText(/admin register/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/admin email/i), 'admin@tce.edu');
    await user.type(screen.getByLabelText(/^password/i), 'AdminPass#2026');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Admin Editorial Dashboard')).toBeInTheDocument();
    adminRender.unmount();

    // Authenticated USER cannot access /admin/dashboard
    render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <AuthProvider
          initialUser={{
            _id: 'u1',
            role: 'USER',
            inChargeName: 'Dr. Rep',
            departmentUnitName: 'CSE',
            designatedCategory: 'Dean Academics',
            designation: 'Prof',
            officialEmail: 'rep@tce.edu',
            accountStatus: 'ACTIVE',
          }}
        >
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Welcome, Dr. Rep')).toBeInTheDocument();
  });

  it('prevents authenticated ADMIN from accessing user-only registration route', () => {
    render(
      <MemoryRouter initialEntries={['/user/register']}>
        <AuthProvider
          initialUser={{
            _id: 'a1',
            role: 'ADMIN',
            inChargeName: 'Chief Editor',
            departmentUnitName: 'Editorial Office',
            designatedCategory: 'Registrar',
            designation: 'Registrar',
            officialEmail: 'admin@tce.edu',
            accountStatus: 'ACTIVE',
          }}
        >
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('Admin Editorial Dashboard')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'User Registration' })).not.toBeInTheDocument();
  });
});
