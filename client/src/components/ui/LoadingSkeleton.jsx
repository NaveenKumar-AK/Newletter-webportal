import React from 'react';

export function LoadingSkeleton({ variant = 'text', lines = 3, className = '' }) {
  if (variant === 'card') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading card"
        className={`animate-pulse rounded-xl border border-slate-200 bg-white p-6 shadow-card ${className}`}
      >
        <div className="h-5 w-1/3 rounded bg-slate-200" />
        <div className="mt-3 h-3 w-2/3 rounded bg-slate-100" />
        <div className="mt-6 space-y-2.5">
          <div className="h-3 rounded bg-slate-100" />
          <div className="h-3 w-5/6 rounded bg-slate-100" />
        </div>
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading table rows"
        className={`animate-pulse space-y-3 ${className}`}
      >
        {Array.from({ length: lines }).map((_, idx) => (
          <div key={idx} className="grid grid-cols-4 gap-4 rounded-lg border border-slate-100 bg-white p-4">
            <div className="h-3.5 rounded bg-slate-200" />
            <div className="h-3.5 rounded bg-slate-100" />
            <div className="h-3.5 rounded bg-slate-100" />
            <div className="h-3.5 rounded bg-slate-200" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading content"
      className={`animate-pulse space-y-2.5 ${className}`}
    >
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={`h-3.5 rounded bg-slate-200 ${idx === lines - 1 ? 'w-3/4' : 'w-full'}`}
        />
      ))}
    </div>
  );
}
