import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { AppRoutes } from '../src/App.jsx';

describe('Module 04: Landing Page & Role Selection', () => {
  it('renders institutional header, welcome copy, and role cards without Admin Sign Up', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider skipInitialFetch>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('THIAGARAJAR COLLEGE OF ENGINEERING')).toBeInTheDocument();
    expect(screen.getByText('ANNUAL NEWSLETTER 2026')).toBeInTheDocument();
    expect(screen.getByText('Content Submission Portal')).toBeInTheDocument();

    expect(
      screen.getByRole('heading', { name: 'Welcome to the Annual Newsletter 2026 Portal' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Submit, manage and review departmental achievements, events and highlights for the TCE Annual Newsletter 2026.',
      ),
    ).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Admin Portal' })).toBeInTheDocument();
    expect(
      screen.getByText('Manage, review and approve department newsletter submissions.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /admin sign in/i })).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'User Portal' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Submit departmental events, achievements, photographs and newsletter content.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /user sign in/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /user register/i })).toBeInTheDocument();

    // Admin registration / sign up must never be displayed
    expect(screen.queryByText(/admin registration/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/admin sign up/i)).not.toBeInTheDocument();
  });

  it('navigates cleanly to /admin/login, /user/login, and /user/register and back', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider skipInitialFetch>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    // Admin Sign In -> /admin/login
    await user.click(screen.getByRole('button', { name: /admin sign in/i }));
    expect(screen.getByRole('heading', { name: 'Admin Sign In' })).toBeInTheDocument();
    expect(screen.queryByText(/admin registration/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /back to role selection/i }));
    expect(
      screen.getByRole('heading', { name: 'Welcome to the Annual Newsletter 2026 Portal' }),
    ).toBeInTheDocument();

    // User Sign In -> /user/login
    await user.click(screen.getByRole('button', { name: /user sign in/i }));
    expect(screen.getByRole('heading', { name: 'User Sign In' })).toBeInTheDocument();

    // Cross-link to /user/register
    await user.click(screen.getByRole('link', { name: /new unit\? register/i }));
    expect(screen.getByRole('heading', { name: 'User Registration' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /back to role selection/i }));

    // Direct User Register button -> /user/register
    await user.click(screen.getByRole('button', { name: /user register/i }));
    expect(screen.getByRole('heading', { name: 'User Registration' })).toBeInTheDocument();
  });

  it('supports mobile navigation drawer opening, route navigation, and closing', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider skipInitialFetch>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: /open navigation menu/i }));

    const mobileDialog = screen.getByRole('dialog', { name: /mobile navigation/i });
    expect(mobileDialog).toHaveAttribute('aria-hidden', 'false');

    const mobileAdminLink = within(mobileDialog).getByRole('link', { name: /admin sign in/i });
    await user.click(mobileAdminLink);

    expect(screen.getByRole('heading', { name: 'Admin Sign In' })).toBeInTheDocument();
    expect(mobileDialog).toHaveAttribute('aria-hidden', 'true');
  });
});
