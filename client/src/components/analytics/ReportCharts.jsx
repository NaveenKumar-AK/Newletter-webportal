import React from 'react';
import { EmptyState } from '../ui/EmptyState.jsx';

export function DepartmentComparisonBarChart({ data = [] }) {
  if (!data || data.length === 0) {
    return (
      <EmptyState
        title="No department chart data"
        description="Department comparison bars will display once submissions match the active filters."
      />
    );
  }

  const visibleRows = data.slice(0, 8);
  const maxVal = Math.max(1, ...visibleRows.map((d) => d.total || 0));

  return (
    <div className="space-y-4" data-testid="department-bar-chart">
      <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#142F50]" aria-hidden="true" />
          Total Submissions
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#0F766E]" aria-hidden="true" />
          Approved
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#D6A84F]" aria-hidden="true" />
          Pending
        </span>
      </div>

      <svg
        role="img"
        aria-label="Bar chart comparing department submissions"
        viewBox={`0 0 600 ${visibleRows.length * 52 + 12}`}
        className="w-full overflow-visible"
      >
        {visibleRows.map((row, idx) => {
          const y = idx * 52 + 8;
          const totalWidth = Math.round(((row.total || 0) / maxVal) * 320);
          const approvedWidth = Math.round(((row.approved || 0) / maxVal) * 320);
          const pendingWidth = Math.round(((row.pending || 0) / maxVal) * 320);
          const label =
            row.departmentUnit.length > 26
              ? `${row.departmentUnit.slice(0, 24)}…`
              : row.departmentUnit;

          return (
            <g key={`${row.departmentUnit}-${idx}`} transform={`translate(0, ${y})`}>
              <text x="0" y="14" fontSize="11" fontWeight="600" fill="#263445">
                {label}
              </text>
              <text x="592" y="14" fontSize="11" fontWeight="600" textAnchor="end" fill="#142F50">
                {row.total} ({row.completionPercentage}%)
              </text>
              <rect x="200" y="4" width={Math.max(2, totalWidth)} height="8" rx="3" fill="#142F50" />
              <rect x="200" y="15" width={approvedWidth} height="8" rx="3" fill="#0F766E" />
              <rect x="200" y="26" width={pendingWidth} height="6" rx="3" fill="#D6A84F" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function SubmissionTrendsLineChart({ data = [] }) {
  if (!data || data.length === 0) {
    return (
      <EmptyState
        title="No trend data yet"
        description="Monthly submission trends will appear once timestamped submissions exist."
      />
    );
  }

  const width = 560;
  const height = 210;
  const padLeft = 36;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 38;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const maxY = Math.max(1, ...data.map((d) => d.totalCount || 0));

  const xPos = (idx) => {
    if (data.length === 1) return padLeft + innerW / 2;
    return padLeft + (idx / (data.length - 1)) * innerW;
  };
  const yPos = (val) => padTop + innerH - (val / maxY) * innerH;

  const totalPoints = data.map((d, idx) => `${xPos(idx)},${yPos(d.totalCount || 0)}`).join(' ');
  const approvedPoints = data
    .map((d, idx) => `${xPos(idx)},${yPos(d.approvedCount || 0)}`)
    .join(' ');

  return (
    <div className="space-y-3" data-testid="submission-trends-line-chart">
      <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#142F50]" aria-hidden="true" />
          All Submissions
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#0F766E]" aria-hidden="true" />
          Approved Submissions
        </span>
      </div>

      <svg
        role="img"
        aria-label="Line chart of monthly submission trends"
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
      >
        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + innerH - ratio * innerH;
          const labelVal = Math.round(ratio * maxY);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray="3 3"
              />
              <text x={padLeft - 8} y={y + 4} fontSize="10" textAnchor="end" fill="#64748B">
                {labelVal}
              </text>
            </g>
          );
        })}

        {data.length > 1 && (
          <>
            <polyline fill="none" stroke="#142F50" strokeWidth="2.5" points={totalPoints} />
            <polyline fill="none" stroke="#0F766E" strokeWidth="2" points={approvedPoints} />
          </>
        )}

        {data.map((d, idx) => {
          const cx = xPos(idx);
          const cyTotal = yPos(d.totalCount || 0);
          const cyApp = yPos(d.approvedCount || 0);
          return (
            <g key={d.period}>
              <circle cx={cx} cy={cyTotal} r="4.5" fill="#142F50" />
              <circle cx={cx} cy={cyApp} r="3.5" fill="#0F766E" />
              <text x={cx} y={cyTotal - 8} fontSize="10" fontWeight="600" textAnchor="middle" fill="#142F50">
                {d.totalCount}
              </text>
              <text x={cx} y={height - 12} fontSize="10" textAnchor="middle" fill="#475569">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function StatusDistributionDoughnutChart({ data = [], total = 0 }) {
  if (!data || total === 0) {
    return (
      <EmptyState
        title="No status distribution data"
        description="Status breakdown doughnut chart will appear once submissions exist."
      />
    );
  }

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div
      className="flex flex-col items-center gap-6 sm:flex-row"
      data-testid="status-doughnut-chart"
    >
      <svg
        role="img"
        aria-label="Doughnut chart showing submission status distribution"
        viewBox="0 0 120 120"
        className="h-44 w-44 shrink-0"
      >
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="16" />
        {data
          .filter((slice) => slice.count > 0)
          .map((slice) => {
            const fraction = slice.count / total;
            const dashLength = fraction * circumference;
            const dashOffset = -cumulative * circumference;
            cumulative += fraction;
            return (
              <circle
                key={slice.status}
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth="16"
                strokeDasharray={`${dashLength} ${circumference}`}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 60 60)"
              />
            );
          })}
        <text x="60" y="57" fontSize="18" fontWeight="700" textAnchor="middle" fill="#142F50">
          {total}
        </text>
        <text x="60" y="71" fontSize="8.5" fontWeight="600" textAnchor="middle" fill="#64748B">
          TOTAL
        </text>
      </svg>

      <ul className="w-full space-y-2 text-xs">
        {data.map((slice) => (
          <li
            key={slice.status}
            className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2"
          >
            <span className="flex items-center gap-2 font-medium text-tce-text">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: slice.color }}
                aria-hidden="true"
              />
              {slice.label}
            </span>
            <span className="font-mono font-semibold text-tce-primary">
              {slice.count} ({slice.percentage}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
