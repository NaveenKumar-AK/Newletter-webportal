import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ProtectedRoute, PublicOnlyRoute } from './components/auth/RouteGuards.jsx';
import { PublicLayout } from './layouts/PublicLayout.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';
import { ToastProvider } from './components/ui/ToastProvider.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { AdminLoginPage } from './pages/auth/AdminLoginPage.jsx';
import { SectorAdminLoginPage } from './pages/auth/SectorAdminLoginPage.jsx';
import { UserLoginPage } from './pages/auth/UserLoginPage.jsx';
import { UserRegisterPage } from './pages/auth/UserRegisterPage.jsx';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage.jsx';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage.jsx';
import { UserDashboardPage } from './pages/user/UserDashboardPage.jsx';
import { MySubmissionsPage } from './pages/user/MySubmissionsPage.jsx';
import { NewSubmissionPage } from './pages/user/NewSubmissionPage.jsx';
import { SubmissionDetailPage } from './pages/user/SubmissionDetailPage.jsx';
import { EditSubmissionPage } from './pages/user/EditSubmissionPage.jsx';
import { UserProfilePage } from './pages/user/UserProfilePage.jsx';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage.jsx';
import { AdminDepartmentsPage } from './pages/admin/AdminDepartmentsPage.jsx';
import { AdminSubmissionsPage } from './pages/admin/AdminSubmissionsPage.jsx';
import { AdminSubmissionDetailPage } from './pages/admin/AdminSubmissionDetailPage.jsx';
import { AdminReportsPage } from './pages/admin/AdminReportsPage.jsx';
import { SectorAdminDashboardPage } from './pages/sector/SectorAdminDashboardPage.jsx';
import { SectorSubmissionDetailPage } from './pages/sector/SectorSubmissionDetailPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { GuidelinesPage } from './pages/GuidelinesPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route element={<PublicOnlyRoute />}>
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/sector/login" element={<SectorAdminLoginPage />} />
          <Route path="/user/login" element={<UserLoginPage />} />
          <Route path="/user/register" element={<UserRegisterPage />} />
        </Route>
      </Route>

      <Route element={<AppLayout />}>
        <Route element={<ProtectedRoute allowedRoles={['USER']} />}>
          <Route path="/user/dashboard" element={<UserDashboardPage />} />
          <Route path="/user/submissions" element={<MySubmissionsPage />} />
          <Route path="/user/submissions/new" element={<NewSubmissionPage />} />
          <Route path="/user/submissions/:id" element={<SubmissionDetailPage />} />
          <Route path="/user/submissions/:id/edit" element={<EditSubmissionPage />} />
          <Route path="/user/profile" element={<UserProfilePage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          <Route path="/admin/departments" element={<AdminDepartmentsPage />} />
          <Route
            path="/admin/submissions"
            element={
              <AdminSubmissionsPage
                presetStatus="ALL"
                title="All Submissions"
                subtitle="Filter, search, and review all departmental newsletter submissions."
              />
            }
          />
          <Route
            path="/admin/submissions/pending"
            element={
              <AdminSubmissionsPage
                presetStatus="PENDING"
                title="Pending Submissions"
                subtitle="Submitted and under-review entries awaiting editorial decisions."
              />
            }
          />
          <Route
            path="/admin/submissions/pending-admin"
            element={
              <AdminSubmissionsPage
                presetStatus="PENDING_ADMIN_APPROVAL"
                title="Pending Admin Approval"
                subtitle="Submissions verified by their sector administrator and awaiting final editorial decision."
              />
            }
          />
          <Route
            path="/admin/submissions/approved"
            element={
              <AdminSubmissionsPage
                presetStatus="APPROVED"
                title="Approved Submissions"
                subtitle="Departmental submissions approved for the 2026 Annual Newsletter."
              />
            }
          />
          <Route
            path="/admin/submissions/rejected"
            element={
              <AdminSubmissionsPage
                presetStatus="REJECTED"
                title="Rejected Submissions"
                subtitle="Submissions that were rejected during editorial review."
              />
            }
          />
          <Route
            path="/admin/submissions/changes-requested"
            element={
              <AdminSubmissionsPage
                presetStatus="CHANGES_REQUESTED"
                title="Changes Requested"
                subtitle="Submissions returned to departments with administrator remarks."
              />
            }
          />
          <Route path="/admin/submissions/:id" element={<AdminSubmissionDetailPage />} />
          <Route path="/admin/reports" element={<AdminReportsPage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['SECTOR_ADMIN']} />}>
          <Route path="/sector/dashboard" element={<SectorAdminDashboardPage />} />
          <Route path="/sector/submissions/:id" element={<SectorSubmissionDetailPage />} />
        </Route>

        <Route path="/status" element={<HomePage />} />
        <Route path="/guidelines" element={<GuidelinesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
        <ToastProvider />
      </AuthProvider>
    </BrowserRouter>
  );
}
