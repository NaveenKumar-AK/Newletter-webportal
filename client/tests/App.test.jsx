import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { AppRoutes } from '../src/App.jsx';
import * as apiModule from '../src/services/api.js';
import { DESIGNATED_PERSONS } from '../src/constants/categories.js';

vi.mock('../src/services/api.js', async () => {
  const actual = await vi.importActual('../src/services/api.js');
  return {
    ...actual,
    fetchApiHealth: vi.fn(),
  };
});

describe('Module 1: Frontend Portal Shell & Branding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders TCE branding, backend health status, and all 18 designated categories', async () => {
    apiModule.fetchApiHealth.mockResolvedValue({
      success: true,
      data: {
        service: 'tce-newsletter-2026-api',
        status: 'ok',
        database: { state: 'connected', connected: true },
        fileStorage: 'mongodb-gridfs',
        fileStorageReady: true,
        categoriesCount: 18,
      },
    });

    render(
      <MemoryRouter initialEntries={['/status']}>
        <AuthProvider skipInitialFetch>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('TCE Annual Newsletter 2026')).toBeInTheDocument();
    expect(screen.getByText('Welcome to the TCE Annual Newsletter 2026 Portal')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('API Online')).toBeInTheDocument();
    });

    for (const category of DESIGNATED_PERSONS) {
      expect(screen.getByText(category)).toBeInTheDocument();
    }
  });

  it('shows clear error banner when backend API is unreachable and allows retrying', async () => {
    apiModule.fetchApiHealth
      .mockRejectedValueOnce({ normalizedMessage: 'Network Error' })
      .mockResolvedValueOnce({
        success: true,
        data: {
          service: 'tce-newsletter-2026-api',
          status: 'ok',
          database: { state: 'disconnected', connected: false },
          fileStorage: 'mongodb-gridfs',
          fileStorageReady: false,
        },
      });

    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/status']}>
        <AuthProvider skipInitialFetch>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Backend connection unavailable');
    });

    await user.click(screen.getByRole('button', { name: /refresh status/i }));

    await waitFor(() => {
      expect(screen.getByText('API Online')).toBeInTheDocument();
    });
  });

  it('navigates between Portal Status and Submission Guidelines', async () => {
    apiModule.fetchApiHealth.mockResolvedValue({
      success: true,
      data: {
        service: 'tce-newsletter-2026-api',
        status: 'ok',
        database: { state: 'connected', connected: true },
        fileStorage: 'mongodb-gridfs',
        fileStorageReady: true,
      },
    });

    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/status']}>
        <AuthProvider skipInitialFetch>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('link', { name: /submission guidelines/i }));

    expect(
      screen.getByText('Newsletter 2026 Content & Quality Standards'),
    ).toBeInTheDocument();
    expect(screen.getByText('Year Highlights - JAN 2026 - DEC 2026')).toBeInTheDocument();
    expect(screen.getByText('Photographs & Captions')).toBeInTheDocument();
    expect(screen.getByText(/DPI metadata alone cannot guarantee physical print sharpness/i)).toBeInTheDocument();
  });
});
