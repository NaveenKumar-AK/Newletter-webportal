import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  FileEdit,
  FileSpreadsheet,
  FileText,
  FilterX,
  Percent,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { FormInput } from '../../components/forms/FormInput.jsx';
import { SelectDropdown } from '../../components/forms/SelectDropdown.jsx';
import { StatisticCard } from '../../components/ui/StatisticCard.jsx';
import { SecondaryButton } from '../../components/ui/SecondaryButton.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton.jsx';
import {
  DepartmentComparisonBarChart,
  StatusDistributionDoughnutChart,
  SubmissionTrendsLineChart,
} from '../../components/analytics/ReportCharts.jsx';
import { DESIGNATED_PERSON_OPTIONS } from '../../constants/categories.js';
import * as adminService from '../../services/admin.service.js';
import { formatDisplayDate } from '../../utils/formatters.js';
import { notify } from '../../utils/toast.js';

const CATEGORY_OPTIONS = [
  { value: 'ALL', label: 'All Categories' },
  ...DESIGNATED_PERSON_OPTIONS,
];

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'PENDING', label: 'Pending (Submitted + Under Review)' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'PENDING_SECTOR_VERIFICATION', label: 'Pending Sector Verification' },
  { value: 'UNDER_SECTOR_REVIEW', label: 'Under Sector Review' },
  { value: 'CHANGES_REQUESTED_FROM_USER', label: 'Changes Requested from User' },
  { value: 'PENDING_ADMIN_APPROVAL', label: 'Pending Admin Approval' },
  { value: 'CHANGES_REQUESTED_BY_ADMIN', label: 'Changes Requested by Admin' },
  { value: 'UNDER_REVIEW', label: 'Under Review' },
  { value: 'CHANGES_REQUESTED', label: 'Changes Requested' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'REJECTED_BY_SECTOR_ADMIN', label: 'Rejected by Sector Administrator' },
  { value: 'REJECTED_BY_ADMIN', label: 'Rejected by Admin' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'DRAFT', label: 'Draft' },
];

const PERIOD_OPTIONS = [
  { value: '2026', label: '2026 Edition' },
  { value: '2025', label: '2025 Edition' },
  { value: 'ALL', label: 'All Reporting Years' },
];

function triggerBlobDownload(blob, filename) {
  if (typeof window === 'undefined' || !blob) return;
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
}

export function AdminReportsPage() {
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [reportingYear, setReportingYear] = useState('2026');
  const [submittedDate, setSubmittedDate] = useState('');

  const [report, setReport] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [breakdown, setBreakdown] = useState([]);
  const [newsletterSummary, setNewsletterSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exportingFormat, setExportingFormat] = useState('');
  const [error, setError] = useState('');

  const buildActiveParams = useCallback(
    () => ({
      reportingYear: reportingYear || '2026',
      department: departmentFilter.trim() || undefined,
      designatedCategory: categoryFilter !== 'ALL' ? categoryFilter : undefined,
      submissionStatus: statusFilter !== 'ALL' ? statusFilter : undefined,
      submittedDate: submittedDate || undefined,
    }),
    [reportingYear, departmentFilter, categoryFilter, statusFilter, submittedDate],
  );

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = buildActiveParams();
      const hasAnalytics =
        Object.hasOwn(adminService, 'fetchAdminAnalytics') &&
        typeof adminService.fetchAdminAnalytics === 'function';
      const hasSummary =
        Object.hasOwn(adminService, 'fetchAdminNewsletterSummary') &&
        typeof adminService.fetchAdminNewsletterSummary === 'function';

      const [summaryRes, categoryRes, analyticsRes, newsletterRes] = await Promise.all([
        adminService.fetchAdminReportSummary(params),
        adminService.fetchAdminCategoryReport(params),
        hasAnalytics ? adminService.fetchAdminAnalytics(params) : Promise.resolve(null),
        hasSummary ? adminService.fetchAdminNewsletterSummary(params) : Promise.resolve(null),
      ]);

      setReport(summaryRes?.data?.report || null);
      setBreakdown(categoryRes?.data?.breakdown || []);
      setAnalytics(analyticsRes?.data || null);
      setNewsletterSummary(newsletterRes?.data || null);
    } catch (err) {
      setError(err.normalizedMessage || 'Unable to load analytics report data.');
    } finally {
      setLoading(false);
    }
  }, [buildActiveParams]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleResetFilters = () => {
    setDepartmentFilter('');
    setCategoryFilter('ALL');
    setStatusFilter('ALL');
    setReportingYear('2026');
    setSubmittedDate('');
  };

  const handleExport = async (format) => {
    setExportingFormat(format);
    try {
      const blob = await adminService.downloadAdminReportExport(format, buildActiveParams());
      const extMap = { excel: 'xlsx', csv: 'csv', pdf: 'pdf' };
      triggerBlobDownload(
        blob,
        `tce-newsletter-${reportingYear}-report.${extMap[format] || format}`,
      );
      notify.success(`${format.toUpperCase()} report downloaded.`);
    } catch (err) {
      notify.error(err.normalizedMessage || `Unable to export ${format.toUpperCase()} report.`);
    } finally {
      setExportingFormat('');
    }
  };

  const summary = analytics?.summary || report || {};
  const departmentStats = analytics?.departmentStats || [];
  const submissionTrends = analytics?.submissionTrends || [];
  const statusDistribution = analytics?.statusDistribution || [];
  const approvedItems = newsletterSummary?.items || [];

  const departmentColumns = [
    {
      key: 'departmentUnit',
      header: 'Department / Unit',
      render: (row) => (
        <div>
          <p className="font-medium text-tce-text">{row.departmentUnit}</p>
          <p className="text-xs text-slate-500">{row.designatedCategory}</p>
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'center',
      render: (row) => <span className="font-mono font-semibold text-tce-primary">{row.total}</span>,
    },
    {
      key: 'approved',
      header: 'Approved',
      align: 'center',
      render: (row) => <StatusBadge variant="success">{row.approved}</StatusBadge>,
    },
    {
      key: 'pending',
      header: 'Pending',
      align: 'center',
      render: (row) => <StatusBadge variant="accent">{row.pending}</StatusBadge>,
    },
    {
      key: 'changesRequested',
      header: 'Changes Req.',
      align: 'center',
      render: (row) => <StatusBadge variant="warning">{row.changesRequested}</StatusBadge>,
    },
    {
      key: 'rejected',
      header: 'Rejected',
      align: 'center',
      render: (row) => <StatusBadge variant="error">{row.rejected}</StatusBadge>,
    },
    {
      key: 'completionPercentage',
      header: 'Completion %',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-tce-secondary">
          {row.completionPercentage}%
        </span>
      ),
    },
  ];

  const categoryColumns = [
    {
      key: 'designatedCategory',
      header: 'Designated Category / Unit Group',
      render: (row) => <span className="font-medium text-tce-text">{row.designatedCategory}</span>,
    },
    {
      key: 'total',
      header: 'Total',
      align: 'center',
      render: (row) => <span className="font-mono font-semibold text-tce-primary">{row.total}</span>,
    },
    {
      key: 'approved',
      header: 'Approved',
      align: 'center',
      render: (row) => <StatusBadge variant="success">{row.approved}</StatusBadge>,
    },
    {
      key: 'submitted',
      header: 'Submitted',
      align: 'center',
      render: (row) => <StatusBadge variant="info">{row.submitted}</StatusBadge>,
    },
    {
      key: 'changesRequested',
      header: 'Changes Requested',
      align: 'center',
      render: (row) => <StatusBadge variant="warning">{row.changesRequested}</StatusBadge>,
    },
  ];

  return (
    <div className="space-y-6">
      <Card
        title="Reports & Analytics (2026 Edition)"
        subtitle="Department-wise analytics, visual charts, verified exports, and consolidated approved newsletter data."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SecondaryButton
              size="sm"
              variant="outline"
              leftIcon={FilterX}
              onClick={handleResetFilters}
            >
              Reset
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              variant="outline"
              leftIcon={RefreshCw}
              onClick={loadReports}
            >
              Refresh
            </SecondaryButton>
          </div>
        }
      >
        {/* Filter Controls */}
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <FormInput
            label="Department"
            placeholder="e.g., CSE, EEE..."
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
          />
          <SelectDropdown
            label="Designated Category"
            options={CATEGORY_OPTIONS}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          />
          <SelectDropdown
            label="Submission Status"
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          />
          <SelectDropdown
            label="Reporting Period"
            options={PERIOD_OPTIONS}
            value={reportingYear}
            onChange={(e) => setReportingYear(e.target.value)}
          />
          <FormInput
            label="Submission Date"
            type="date"
            value={submittedDate}
            onChange={(e) => setSubmittedDate(e.target.value)}
          />
        </div>

        {/* Export Actions */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-xs font-medium text-slate-600">
            Export filtered MongoDB analytics and approved newsletter summaries:
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <SecondaryButton
              size="sm"
              variant="teal"
              leftIcon={FileSpreadsheet}
              isLoading={exportingFormat === 'excel'}
              onClick={() => handleExport('excel')}
            >
              Export Excel
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              variant="outline"
              leftIcon={Download}
              isLoading={exportingFormat === 'csv'}
              onClick={() => handleExport('csv')}
            >
              Export CSV
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              variant="outline"
              leftIcon={FileText}
              isLoading={exportingFormat === 'pdf'}
              onClick={() => handleExport('pdf')}
            >
              Export PDF
            </SecondaryButton>
          </div>
        </div>

        {error && (
          <AlertBanner variant="error" title="Report Load Error" className="mb-4">
            {error}
          </AlertBanner>
        )}

        {loading && !report && !analytics ? (
          <LoadingSkeleton variant="card" lines={4} />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <StatisticCard
                title="Total Submissions"
                value={summary?.totalSubmissions ?? 0}
                icon={FileText}
                accent="navy"
              />
              <StatisticCard
                title="Approved Submissions"
                value={summary?.approvedSubmissions ?? 0}
                icon={CheckCircle2}
                accent="teal"
              />
              <StatisticCard
                title="Pending Submissions"
                value={summary?.pendingSubmissions ?? 0}
                icon={Clock}
                accent="gold"
              />
              <StatisticCard
                title="Changes Requested"
                value={summary?.changesRequestedSubmissions ?? 0}
                icon={FileEdit}
                accent="gold"
              />
              <StatisticCard
                title="Rejected Submissions"
                value={summary?.rejectedSubmissions ?? 0}
                icon={XCircle}
                accent="navy"
              />
              <StatisticCard
                title="Completion Rate"
                value={`${summary?.completionPercentage ?? 0}%`}
                icon={Percent}
                accent="teal"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <StatisticCard
                title="Total Events"
                value={summary?.totalEvents ?? 0}
                icon={CalendarDays}
                accent="gold"
              />
              <StatisticCard
                title="Total Achievements"
                value={summary?.totalAchievements ?? 0}
                icon={Award}
                accent="teal"
              />
              <StatisticCard
                title="Total Photographs"
                value={summary?.totalPhotographs ?? 0}
                icon={Camera}
                accent="navy"
              />
            </div>
          </div>
        )}
      </Card>

      {/* Visual Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Department Submission Comparison"
          subtitle="Total, approved, and pending counts across departments."
        >
          <DepartmentComparisonBarChart data={departmentStats} />
        </Card>

        <Card
          title="Status Distribution"
          subtitle="Proportion of submissions across editorial lifecycle stages."
        >
          <StatusDistributionDoughnutChart
            data={statusDistribution}
            total={summary?.totalSubmissions ?? 0}
          />
        </Card>
      </div>

      <Card
        title="Submission Trends Over Time"
        subtitle="Monthly submission and approval trajectory derived directly from submission dates."
      >
        <SubmissionTrendsLineChart data={submissionTrends} />
      </Card>

      {/* Department-Wise Report Table */}
      <Card
        title="Department-Wise Submission Statistics"
        subtitle="Real-time statistics grouped by department/unit with completion percentage."
      >
        <DataTable
          columns={departmentColumns}
          data={departmentStats}
          rowKey={(row, idx) => `${row.departmentUnit}-${row.designatedCategory}-${idx}`}
          isLoading={loading}
          emptyTitle="No matching department records"
          emptyDescription="No submissions matched the active report filters."
        />
      </Card>

      {/* Consolidated Approved Newsletter Content Summary */}
      <Card
        title="Approved Newsletter Content Summary"
        subtitle="Consolidated publication-ready content sourced exclusively from APPROVED submissions. Missing or unverified metrics are shown explicitly."
        action={<StatusBadge variant="success">{approvedItems.length} Approved Units</StatusBadge>}
      >
        {approvedItems.length === 0 ? (
          <EmptyState
            title="No approved newsletter content matching filters"
            description="Only submissions in APPROVED status appear in the consolidated newsletter content summary."
          />
        ) : (
          <div className="space-y-6" data-testid="consolidated-newsletter-summary">
            {approvedItems.map((item) => (
              <div
                key={item.submissionId}
                className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-tce-primary">{item.departmentUnit}</h3>
                    <p className="text-xs text-slate-600">
                      {item.designatedCategory} • In-charge: {item.inChargeName} ({item.designation})
                      • Approved: {formatDisplayDate(item.reviewedAt)}
                    </p>
                  </div>
                  <StatusBadge variant="success">Approved ({item.reportingYear})</StatusBadge>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Year Highlights - JAN 2026 - DEC 2026
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-tce-text">
                    {item.yearAtAGlance}
                  </p>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <p className="text-xs font-semibold text-tce-primary">
                      Major Events ({item.events.length})
                    </p>
                    {item.events.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                        {item.events.map((ev, i) => (
                          <li key={i}>
                            <span className="font-medium">{ev.title}</span> ({ev.venue})
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">None reported</p>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <p className="text-xs font-semibold text-tce-primary">
                      Achievements ({item.achievements.length})
                    </p>
                    {item.achievements.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                        {item.achievements.map((ach, i) => {
                          const detail = [ach.recipientName, ach.rankPrize].filter(Boolean).join(' — ');
                          return (
                            <li key={i}>
                              <span className="font-medium">{ach.achievementTitle}</span>
                              {detail ? ` — ${detail}` : ''}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">None reported</p>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <p className="text-xs font-semibold text-tce-primary">
                      Photograph Information ({item.photographs.length})
                    </p>
                    {item.photographs.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                        {item.photographs.map((ph, i) => (
                          <li key={i}>
                            <span className="font-medium">{ph.title}</span> ({ph.width}×{ph.height}{' '}
                            px, {ph.qualityStatus})
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">None reported</p>
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-semibold text-tce-primary">
                    Statistical Indicators & Verified Sources
                  </p>
                  {item.statisticalIndicators.length > 0 ? (
                    <div className="mt-2 overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                        <thead className="bg-slate-50 font-semibold text-slate-700">
                          <tr>
                            <th className="px-2.5 py-1.5">Indicator</th>
                            <th className="px-2.5 py-1.5">Value</th>
                            <th className="px-2.5 py-1.5">Unit</th>
                            <th className="px-2.5 py-1.5">Reporting Period</th>
                            <th className="px-2.5 py-1.5">Verified Source</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {item.statisticalIndicators.map((stat, i) => (
                            <tr key={i}>
                              <td className="px-2.5 py-1.5 font-medium">{stat.indicator}</td>
                              <td className="px-2.5 py-1.5">
                                {stat.value === 'Missing' ? (
                                  <span className="inline-flex items-center gap-1 text-amber-700">
                                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                    Missing
                                  </span>
                                ) : (
                                  stat.value
                                )}
                              </td>
                              <td className="px-2.5 py-1.5">{stat.unit}</td>
                              <td className="px-2.5 py-1.5">{stat.reportingPeriod}</td>
                              <td className="px-2.5 py-1.5">
                                {stat.verifiedSource === 'Unverified' ? (
                                  <StatusBadge variant="warning">Unverified</StatusBadge>
                                ) : (
                                  stat.verifiedSource
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">
                      No statistical indicators reported (not fabricated).
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* 18 Designated Category Breakdown */}
      <Card
        title="18 Designated Category Participation Breakdown"
        subtitle="Live submission counts grouped by TCE designated contributor categories."
        action={
          <StatusBadge variant="info">
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{breakdown.length} Categories</span>
          </StatusBadge>
        }
      >
        <DataTable
          columns={categoryColumns}
          data={breakdown}
          rowKey="designatedCategory"
          isLoading={loading}
          emptyTitle="No category analytics available"
          emptyDescription="Analytics will populate as departments submit newsletter entries."
        />
      </Card>
    </div>
  );
}
