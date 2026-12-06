import React from 'react';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white px-4 py-4 text-xs text-slate-600 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 sm:flex-row">
        <p className="font-medium text-tce-primary">
          Thiagarajar College of Engineering, Madurai — Annual Newsletter 2026
        </p>
        <p className="text-slate-500">Content Submission & Editorial Quality Verification Portal</p>
      </div>
    </footer>
  );
}
