import React from 'react';
import { NavLink } from 'react-router-dom';
import { Activity, BookOpenCheck, Building2, Home, LogOut, ShieldCheck } from 'lucide-react';

export const DEFAULT_NAV_ITEMS = [
  { to: '/', label: 'Landing & Roles', icon: Home, end: true },
  { to: '/status', label: 'Portal Status', icon: Activity, end: false },
  { to: '/guidelines', label: 'Submission Guidelines', icon: BookOpenCheck, end: false },
];

export function Sidebar({
  navItems = DEFAULT_NAV_ITEMS,
  collapsed = false,
  onLogout,
  className = '',
}) {
  return (
    <aside
      aria-label="Primary Navigation"
      className={`hidden shrink-0 flex-col bg-tce-primary text-white transition-all duration-200 lg:flex ${
        collapsed ? 'w-20' : 'w-64'
      } ${className}`}
    >
      <div
        className={`flex items-center border-b border-white/10 py-4 ${
          collapsed ? 'justify-center px-3' : 'gap-3 px-5'
        }`}
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-tce-accent/20 text-tce-accent">
          <Building2 className="h-5 w-5" aria-hidden="true" />
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-wide text-white">TCE Madurai</p>
            <p className="truncate text-xs text-slate-300">Newsletter 2026</p>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-1.5 px-3 py-5">
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              `flex items-center rounded-lg py-2.5 text-sm font-medium transition-colors ${
                collapsed ? 'justify-center px-2' : 'gap-3 px-3.5'
              } ${
                isActive
                  ? 'bg-white/15 text-white shadow-sm ring-1 ring-tce-accent/40'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0 text-tce-accent" aria-hidden="true" />
            {!collapsed && <span className="truncate">{label}</span>}
          </NavLink>
        ))}
      </nav>

      <div className="space-y-3 border-t border-white/10 p-4">
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            title={collapsed ? 'Logout' : undefined}
            className={`flex w-full items-center rounded-lg py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white ${
              collapsed ? 'justify-center px-2' : 'gap-3 px-3.5'
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0 text-tce-accent" aria-hidden="true" />
            {!collapsed && <span>Logout</span>}
          </button>
        )}

        {collapsed ? (
          <div className="flex justify-center" title="TCE Academic Portal">
            <ShieldCheck className="h-5 w-5 text-tce-accent" aria-hidden="true" />
          </div>
        ) : (
          <div className="rounded-lg bg-white/5 p-3 text-xs text-slate-200">
            <div className="flex items-center gap-2 font-medium text-tce-accent">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Academic Portal</span>
            </div>
            <p className="mt-1 leading-relaxed text-slate-300">
              Thiagarajar College of Engineering, Madurai — Official 2026 Editorial System.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
