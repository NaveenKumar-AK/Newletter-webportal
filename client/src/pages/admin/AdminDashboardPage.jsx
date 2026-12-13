import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileEdit,
  FolderKanban,
  Mail,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { StatisticCard } from '../../components/ui/StatisticCard.jsx';
import { SecondaryButton } from '../../components/ui/SecondaryButton.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import {
  fetchAdminStats,
  fetchAdminSubmissions,
} from '../../services/admin.service.js';
import { formatDisplayDate, formatDisplayDateTime } from '../../utils/formatters.js';

export function AdminDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [recentSubmissions, setRecentSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, submissionsRes] = await Promise.all([
        fetchAdminStats(),
        fetchAdminSubmissions({ page: 1, limit: 5 }),
      ]);
      setStats(statsRes?.data?.stats || null);
      setRecentSubmissions(submissionsRes?.data?.submissions || []);
    } catch (err) {
      setError(err.normalizedMessage || 'Unable to load admin dashboard statistics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const columns = [
    {
      key: '_id',
      header: 'Submission ID',
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-tce-primary">
          #{row._id.slice(-8).toUpperCase()}
        </span>
      ),
    },
    {
      key: 'departmentUnit',
      header: 'Department',
      render: (row) => (
        <div>
          <p className="font-medium text-tce-text">{row.departmentUnit}</p>
          <p className="text-xs text-slate-500">{row.designatedCategory}</p>
        </div>
      ),
    },
    {
      key: 'submittedAt',
      header: 'Submitted Date',
      render: (row) => (
        <span className="text-slate-600">{formatDisplayDate(row.submittedAt, 'Not submitted')}</span>
      ),
    },
    {
      key: 'reportingYear',
      header: 'Reporting Year',
      render: (row) => <span className="text-slate-700">{row.reportingYear}</span>,
    },
    {
      key: 'submissionStatus',
      header: 'Status',
      render: (row) => <StatusBadge status={row.submissionStatus} />,
    },
    {
      key: 'updatedAt',
      header: 'Last Updated',
      render: (row) => (
        <span className="text-xs text-slate-500">{formatDisplayDateTime(row.updatedAt)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Review Action',
      align: 'right',
      render: (row) => (
        <Link
          to={`/admin/submissions/${row._id}`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 rounded-md border border-tce-primary/25 bg-white px-2.5 py-1 text-xs font-medium text-tce-primary hover:bg-tce-primary hover:text-white"
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Review</span>
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Card
        title="Admin Editorial Dashboard"
        subtitle="Manage registered departments, review submissions, and monitor TCE Annual Newsletter 2026 progress."
        action={
          <div className="flex items-center gap-2">
            <StatusBadge variant="accent">Role: {user?.role}</StatusBadge>
            <SecondaryButton
              size="sm"
              variant="outline"
              leftIcon={RefreshCw}
              onClick={loadOverview}
            >
              Refresh
            </SecondaryButton>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-tce-background p-4">
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Administrator
            </p>
            <p className="mt-2 font-semibold text-tce-primary">{user?.inChargeName}</p>
            <p className="mt-1 text-xs text-slate-600">{user?.designation}</p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-tce-background p-4">
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500">
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              Office / Category
            </p>
            <p className="mt-2 font-semibold text-tce-primary">{user?.departmentUnitName}</p>
            <p className="mt-1 text-xs text-slate-600">{user?.designatedCategory}</p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-tce-background p-4">
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              Admin Email
            </p>
            <p className="mt-2 truncate font-semibold text-tce-primary">{user?.officialEmail}</p>
            <p className="mt-1 text-xs text-tce-secondary">Account Status: {user?.accountStatus}</p>
          </div>
        </div>
      </Card>

      {error && (
        <AlertBanner variant="error" title="Dashboard Sync Error">
          {error}
        </AlertBanner>
      )}

      {loading && !stats ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <LoadingSkeleton key={i} variant="card" lines={2} />
          ))}
        </div>
      ) : (
        <section
          aria-label="Live Portal Statistics"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <StatisticCard
            title="Total Registered Users"
            value={stats?.totalUsers ?? 0}
            icon={Users}
            accent="navy"
          />
          <StatisticCard
            title="Total Submissions"
            value={stats?.totalSubmissions ?? 0}
            icon={FolderKanban}
            accent="gold"
          />
          <StatisticCard
            title="Pending Submissions"
            value={stats?.pendingSubmissions ?? 0}
            subtitle={`Awaiting Admin approval: ${stats?.pendingAdminApprovals ?? 0}`}
            icon={Clock}
            accent="gold"
          />
          <StatisticCard
            title="Approved Submissions"
            value={stats?.approvedSubmissions ?? 0}
            icon={CheckCircle2}
            accent="teal"
          />
          <StatisticCard
            title="Rejected Submissions"
            value={stats?.rejectedSubmissions ?? 0}
            icon={XCircle}
            accent="navy"
          />
        </section>
      )}

      <Card
        title="Editorial Queue Shortcuts"
        subtitle="Jump directly to priority departmental workflows."
      >
        <div className="flex flex-wrap gap-3">
          <SecondaryButton
            variant="outline"
            leftIcon={Clock}
            onClick={() => navigate('/admin/submissions/pending-admin')}
          >
            Pending Admin Approval ({stats?.pendingAdminApprovals ?? 0})
          </SecondaryButton>
          <SecondaryButton
            variant="outline"
            leftIcon={FileEdit}
            onClick={() => navigate('/admin/submissions/changes-requested')}
          >
            Changes Requested ({stats?.changesRequestedSubmissions ?? 0})
          </SecondaryButton>
          <SecondaryButton
            variant="outline"
            leftIcon={Building2}
            onClick={() => navigate('/admin/departments')}
          >
            Registered Departments ({stats?.totalUsers ?? 0})
          </SecondaryButton>
          <SecondaryButton
            variant="teal"
            leftIcon={BarChart3}
            onClick={() => navigate('/admin/reports')}
          >
            Reports & Analytics
          </SecondaryButton>
        </div>
      </Card>

      <Card title="Sector-wise Newsletter Statistics" subtitle="Live submission counts by designated sector.">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(stats?.bySector || []).map((sector) => (
            <div key={sector._id || 'unassigned'} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <span className="text-slate-700">{sector._id || 'Unassigned'}</span>
              <StatusBadge variant="info">{sector.count}</StatusBadge>
            </div>
          ))}
          {!stats?.bySector?.length && <p className="text-sm text-slate-500">No submissions yet.</p>}
        </div>
      </Card>

      <Card
        title="Recent Department Submissions"
        subtitle="Latest newsletter submissions across all TCE units."
        action={
          <Link
            to="/admin/submissions"
            className="text-xs font-semibold text-tce-primary hover:text-tce-secondary hover:underline"
          >
            View All Submissions
          </Link>
        }
      >
        <DataTable
          columns={columns}
          data={recentSubmissions}
          isLoading={loading}
          onRowClick={(row) => navigate(`/admin/submissions/${row._id}`)}
          emptyTitle="No submissions received yet"
          emptyDescription="Departmental submissions will appear here once units create or submit entries."
        />
      </Card>
    </div>
  );
}
