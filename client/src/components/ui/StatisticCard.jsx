import React from 'react';

const ACCENT_MAP = {
  navy: {
    bar: 'bg-tce-primary',
    iconBg: 'bg-tce-primary/10 text-tce-primary',
  },
  teal: {
    bar: 'bg-tce-secondary',
    iconBg: 'bg-tce-secondary/10 text-tce-secondary',
  },
  gold: {
    bar: 'bg-tce-accent',
    iconBg: 'bg-tce-accent/20 text-[#8B651E]',
  },
};

export function StatisticCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = 'navy',
  trend,
  className = '',
}) {
  const style = ACCENT_MAP[accent] || ACCENT_MAP.navy;

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-slate-200/80 bg-tce-card p-5 shadow-card ${className}`}
    >
      <div className={`absolute inset-x-0 top-0 h-1 ${style.bar}`} aria-hidden="true" />
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-tce-primary">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-slate-600">{subtitle}</p>}
          {trend && <p className="mt-2 text-xs font-medium text-tce-secondary">{trend}</p>}
        </div>

        {Icon && (
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${style.iconBg}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  );
}
