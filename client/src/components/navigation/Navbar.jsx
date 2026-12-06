import React from 'react';
import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge.jsx';

export function Navbar({
  onOpenMobileMenu,
  isSidebarCollapsed = false,
  onToggleSidebar,
  rightSlot,
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex min-h-[4.25rem] items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-tce-primary transition-colors hover:bg-slate-50 lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          {onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className="hidden items-center justify-center rounded-lg border border-slate-200 p-2 text-tce-primary transition-colors hover:bg-slate-50 lg:inline-flex"
              aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!isSidebarCollapsed}
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}

          <div className="min-w-0">
            <p className="truncate text-[10px] font-semibold uppercase tracking-widest text-tce-secondary">
              Thiagarajar College of Engineering
            </p>
            <h1 className="truncate text-sm font-bold text-tce-primary sm:text-base">
              TCE Annual Newsletter 2026
            </h1>
            <p className="hidden truncate text-xs text-slate-500 sm:block">
              Content Submission Portal
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {rightSlot}
          <StatusBadge variant="accent">Edition 2026</StatusBadge>
        </div>
      </div>
    </header>
  );
}
