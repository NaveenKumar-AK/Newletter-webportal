import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

function buildPageList(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);

  const output = [];
  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      output.push('ellipsis');
    }
    output.push(sorted[i]);
  }
  return output;
}

export function Pagination({
  currentPage = 1,
  totalPages = 1,
  totalItems,
  pageSize = 10,
  onPageChange,
  className = '',
}) {
  if (totalPages <= 1 && !totalItems) return null;

  const safePage = Math.min(Math.max(1, currentPage), Math.max(1, totalPages));
  const pages = buildPageList(safePage, Math.max(1, totalPages));

  const startItem = totalItems ? (safePage - 1) * pageSize + 1 : null;
  const endItem = totalItems ? Math.min(safePage * pageSize, totalItems) : null;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 ${className}`}
    >
      <p className="text-xs text-slate-600">
        {totalItems
          ? `Showing ${startItem}–${endItem} of ${totalItems} results`
          : `Page ${safePage} of ${Math.max(1, totalPages)}`}
      </p>

      <nav aria-label="Pagination" className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange?.(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Previous page"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-tce-primary transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        {pages.map((entry, idx) =>
          entry === 'ellipsis' ? (
            <span key={`e-${idx}`} className="px-2 text-xs text-slate-400">
              ...
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange?.(entry)}
              aria-current={entry === safePage ? 'page' : undefined}
              className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg border px-2 text-xs font-medium transition-colors ${
                entry === safePage
                  ? 'border-tce-primary bg-tce-primary text-white'
                  : 'border-slate-200 bg-white text-tce-text hover:bg-slate-50'
              }`}
            >
              {entry}
            </button>
          ),
        )}

        <button
          type="button"
          onClick={() => onPageChange?.(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label="Next page"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-tce-primary transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}
