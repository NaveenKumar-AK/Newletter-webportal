import React, { useMemo, useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileEdit,
  FilePlus2,
  FolderKanban,
  Home,
  LayoutDashboard,
  LogOut,
  UserCircle2,
  XCircle,
} from 'lucide-react';
import { Navbar } from '../components/navigation/Navbar.jsx';
import { Sidebar } from '../components/navigation/Sidebar.jsx';
import { MobileNav } from '../components/navigation/MobileNav.jsx';
import { Footer } from '../components/navigation/Footer.jsx';
import { SecondaryButton } from '../components/ui/SecondaryButton.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { notify } from '../utils/toast.js';

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const navItems = useMemo(() => {
    if (user?.role === 'ADMIN') {
      return [
        { to: '/admin/dashboard', label: 'Dashboard Overview', icon: LayoutDashboard, end: true },
        { to: '/admin/departments', label: 'Registered Departments', icon: Building2, end: false },
        { to: '/admin/submissions', label: 'All Submissions', icon: FolderKanban, end: true },
        { to: '/admin/submissions/pending-admin', label: 'Pending Submissions', icon: Clock, end: true },
        { to: '/admin/submissions/approved', label: 'Approved Submissions', icon: CheckCircle2, end: true },
        { to: '/admin/submissions/rejected', label: 'Rejected Submissions', icon: XCircle, end: true },
        {
          to: '/admin/submissions/changes-requested',
          label: 'Changes Requested',
          icon: FileEdit,
          end: true,
        },
        { to: '/admin/reports', label: 'Reports and Analytics', icon: BarChart3, end: false },
      ];
    }
    if (user?.role === 'SECTOR_ADMIN') {
      return [
        { to: '/sector/dashboard', label: 'Sector Dashboard', icon: LayoutDashboard, end: true },
      ];
    }
    if (user?.role === 'USER') {
      return [
        { to: '/user/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
        { to: '/user/submissions/new', label: 'New Submission', icon: FilePlus2, end: true },
        { to: '/user/submissions', label: 'My Submissions', icon: FolderKanban, end: false },
        { to: '/user/profile', label: 'Profile', icon: UserCircle2, end: true },
      ];
    }
    return [
      { to: '/', label: 'Landing & Roles', icon: Home, end: true },
      { to: '/status', label: 'Portal Status', icon: Activity, end: false },
      { to: '/guidelines', label: 'Submission Guidelines', icon: BookOpenCheck, end: false },
    ];
  }, [user?.role]);

  const handleLogout = async () => {
    setLoggingOut(true);
    setProfileMenuOpen(false);
    try {
      await logout();
      notify.info('Signed out successfully');
      navigate('/', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const rightSlot = isAuthenticated ? (
    <div className="relative flex items-center gap-2">
      <div className="relative">
        <button
          type="button"
          onClick={() => setProfileMenuOpen((prev) => !prev)}
          aria-expanded={profileMenuOpen}
          aria-haspopup="menu"
          aria-label="Profile menu"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left transition-colors hover:bg-slate-50"
        >
          <UserCircle2 className="h-4 w-4 text-tce-primary" aria-hidden="true" />
          <div className="hidden md:block">
            <p className="text-xs font-semibold leading-tight text-tce-primary">
              {user.inChargeName}
            </p>
            <p className="max-w-[10rem] truncate text-[11px] leading-tight text-slate-500">
              {user.departmentUnitName}
            </p>
          </div>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        </button>

        {profileMenuOpen && (
          <div
            role="menu"
            className="absolute right-0 z-30 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-elevated"
          >
            <div className="border-b border-slate-100 px-3 py-2">
              <p className="truncate text-xs font-semibold text-tce-primary">
                {user.inChargeName}
              </p>
              <p className="truncate text-[11px] text-slate-500">{user.departmentUnitName}</p>
            </div>
            {user.role === 'USER' && (
              <Link
                role="menuitem"
                to="/user/profile"
                onClick={() => setProfileMenuOpen(false)}
                className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-tce-text hover:bg-slate-50"
              >
                <UserCircle2 className="h-4 w-4 text-tce-secondary" aria-hidden="true" />
                <span>Edit Profile</span>
              </Link>
            )}
            <button
              role="menuitem"
              type="button"
              onClick={handleLogout}
              className="mt-0.5 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        )}
      </div>

      <StatusBadge
        variant={user.role === 'ADMIN' ? 'info' : user.role === 'SECTOR_ADMIN' ? 'accent' : 'success'}
        className="hidden sm:inline-flex"
      >
        {user.role === 'SECTOR_ADMIN' ? 'SECTOR ADMIN' : user.role}
      </StatusBadge>

      <SecondaryButton
        size="sm"
        variant="outline"
        leftIcon={LogOut}
        isLoading={loggingOut}
        onClick={handleLogout}
      >
        Sign Out
      </SecondaryButton>
    </div>
  ) : null;

  return (
    <div className="flex min-h-screen bg-tce-background text-tce-text">
      <Sidebar
        navItems={navItems}
        collapsed={sidebarCollapsed}
        onLogout={isAuthenticated ? handleLogout : undefined}
      />
      <MobileNav
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        navItems={navItems}
        onLogout={isAuthenticated ? handleLogout : undefined}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          onOpenMobileMenu={() => setMobileOpen(true)}
          isSidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={() => setSidebarCollapsed((prev) => !prev)}
          rightSlot={rightSlot}
        />

        <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 xs:px-4 sm:px-6 sm:py-6 lg:px-8">
          <Outlet />
        </main>

        <Footer />
      </div>
    </div>
  );
}
