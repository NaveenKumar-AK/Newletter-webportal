import React, { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  BookOpenCheck,
  Building2,
  Home,
  LogIn,
  Menu,
  ShieldCheck,
  ClipboardCheck,
  UserPlus,
} from 'lucide-react';
import { MobileNav } from '../components/navigation/MobileNav.jsx';
import { Footer } from '../components/navigation/Footer.jsx';

const PUBLIC_NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/guidelines', label: 'Guidelines', icon: BookOpenCheck, end: false },
  { to: '/status', label: 'Portal Status', icon: Activity, end: false },
  { to: '/user/login', label: 'User Sign In', icon: LogIn, end: false },
  { to: '/user/register', label: 'User Register', icon: UserPlus, end: false },
  { to: '/admin/login', label: 'Admin Sign In', icon: ShieldCheck, end: false },
  { to: '/sector/login', label: 'Sector Administrator Portal', icon: ClipboardCheck, end: false },
];

export function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-tce-background text-tce-text">
      <MobileNav
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        navItems={PUBLIC_NAV_ITEMS}
      />

      <header className="sticky top-0 z-20 border-b border-tce-primary/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/" className="flex min-w-0 items-center gap-3.5 group">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-tce-primary text-tce-accent shadow-sm transition-transform duration-200 group-hover:scale-105">
              <Building2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-tce-secondary">
                THIAGARAJAR COLLEGE OF ENGINEERING
              </p>
              <p className="truncate text-base font-bold tracking-tight text-tce-primary sm:text-lg">
                ANNUAL NEWSLETTER 2026
              </p>
              <p className="truncate text-xs font-medium text-slate-600">
                Content Submission Portal
              </p>
            </div>
          </Link>

          <nav aria-label="Header Navigation" className="hidden items-center gap-1 md:flex">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-tce-primary/10 text-tce-primary'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-tce-primary'
                }`
              }
            >
              Home
            </NavLink>
            <NavLink
              to="/guidelines"
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-tce-primary/10 text-tce-primary'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-tce-primary'
                }`
              }
            >
              Submission Guidelines
            </NavLink>
            <NavLink
              to="/status"
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-tce-primary/10 text-tce-primary'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-tce-primary'
                }`
              }
            >
              Portal Status
            </NavLink>
          </nav>

          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-tce-primary transition-colors hover:bg-slate-50 md:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}
