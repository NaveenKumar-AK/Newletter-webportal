import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { LoadingSkeleton } from '../ui/LoadingSkeleton.jsx';

export function getDashboardPathForRole(role) {
  if (role === 'ADMIN') return '/admin/dashboard';
  if (role === 'SECTOR_ADMIN') return '/sector/dashboard';
  return '/user/dashboard';
}

export function ProtectedRoute({ allowedRoles }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl py-10">
        <LoadingSkeleton variant="card" />
      </div>
    );
  }

  if (!isAuthenticated) {
    const loginPath = allowedRoles?.includes('ADMIN')
      ? '/admin/login'
      : allowedRoles?.includes('SECTOR_ADMIN')
        ? '/sector/login'
        : '/user/login';
    return <Navigate to={loginPath} state={{ from: location }} replace />;
  }

  if (Array.isArray(allowedRoles) && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardPathForRole(user.role)} replace />;
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <LoadingSkeleton variant="card" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={getDashboardPathForRole(user.role)} replace />;
  }

  return <Outlet />;
}
