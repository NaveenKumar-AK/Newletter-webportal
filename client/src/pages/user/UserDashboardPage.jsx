import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  Eye,
  FileEdit,
  FilePlus2,
  FileText,
  FolderKanban,
  Pencil,
  RefreshCw,
  UserCog,
} from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { StatisticCard } from '../../components/ui/StatisticCard.jsx';
import { PrimaryButton } from '../../components/ui/PrimaryButton.jsx';
import { SecondaryButton } from '../../components/ui/SecondaryButton.jsx';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { SubmissionProgressCard } from '../../components/submissions/SubmissionProgressCard.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import {
  fetchMySubmissions,
  fetchMySubmissionStats,
} from '../../services/submission.service.js';
import * as userService from '../../services/user.service.js';

function formatDate(value) {
  if (!value) return 'Not submitted';
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function UserDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pagination, setPagination] = useState({ page: 1, limit: 5, totalItems: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async (targetPage = page) => {
    setLoading(true);
    setError('');
    try {
      const notifPromise = Object.hasOwn(userService, 'fetchUserNotifications') &&
        typeof userService.fetchUserNotifications === 'function'
        ? userService.fetchUserNotifications(10).catch(() => null)
        : Promise.resolve(null);

      const [statsRes, listRes, notifRes] = await Promise.all([
        fetchMySubmissionStats(),
        fetchMySubmissions({ page: targetPage, limit: 5 }),
        notifPromise,
      ]);
      setStats(statsRes?.data?.stats || null);
      setSubmissions(listRes?.data?.submissions || []);
      if (listRes?.data?.pagination) {
        setPagination(listRes.data.pagination);
      }
      if (notifRes?.data) {
        setNotifications(notifRes.data.notifications || []);
        setUnreadCount(notifRes.data.unreadCount || 0);
      }
    } catch (err) {
      setError(err.normalizedMessage || 'Unable to load dashboard data from the server.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  const handleMarkNotificationRead = async (notifId) => {
    try {
      await userService.markNotificationRead?.(notifId);
      setNotifications((prev) =>
        prev.map((n) => (n._id === notifId ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Non-blocking
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await userService.markAllNotificationsRead?.();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Non-blocking
    }
  };

  useEffect(() => {
    loadDashboard(page);
  }, [page, loadDashboard]);

  const columns = [
    {
      key: '_id',
      header: 'Submission ID',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-tce-primary">
            #{row._id.slice(-8).toUpperCase()}
          </p>
          <p className="text-[11px] text-slate-500">Year {row.reportingYear}</p>
        </div>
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
      header: 'Submission Date',
      render: (row) => <span className="text-xs text-slate-600">{formatDate(row.submittedAt)}</span>,
    },
    {
      key: 'submissionStatus',
      header: 'Status',
      render: (row) => <StatusBadge status={row.submissionStatus} />,
    },
    {
      key: 'updatedAt',
      header: 'Last Updated',
      render: (row) => <span className="text-xs text-slate-600">{formatDate(row.updatedAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (row) => (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <SecondaryButton
            size="sm"
            variant="outline"
            leftIcon={Eye}
            onClick={() => navigate(`/user/submissions/${row._id}`)}
          >
            View
          </SecondaryButton>

          {row.submissionStatus === 'DRAFT' && (
            <PrimaryButton
              size="sm"
              leftIcon={Pencil}
              onClick={() => navigate(`/user/submissions/${row._id}/edit`)}
            >
              Continue Draft
            </PrimaryButton>
          )}

          {['CHANGES_REQUESTED', 'CHANGES_REQUESTED_FROM_USER'].includes(row.submissionStatus) && (
            <SecondaryButton
              size="sm"
              variant="teal"
              leftIcon={FileEdit}
              onClick={() => navigate(`/user/submissions/${row._id}/edit`)}
            >
              Edit
            </SecondaryButton>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Header Banner */}
      <Card
        title={`Welcome, ${user?.inChargeName || 'Department Coordinator'}`}
        subtitle={`${user?.departmentUnitName || ''} • ${user?.designatedCategory || ''} (${user?.designation || ''})`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SecondaryButton
              size="sm"
              variant="outline"
              leftIcon={RefreshCw}
              onClick={() => loadDashboard(page)}
              disabled={loading}
            >
              Refresh
            </SecondaryButton>
            <PrimaryButton
              size="sm"
              leftIcon={FilePlus2}
              onClick={() => navigate('/user/submissions/new')}
            >
              Start New Submission
            </PrimaryButton>
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span>
            Official Email: <strong className="text-tce-primary">{user?.officialEmail}</strong>
          </span>
          <span>•</span>
          <span>
            Account Status: <strong className="text-tce-secondary">{user?.accountStatus}</strong>
          </span>
        </div>
      </Card>

      {error && (
        <AlertBanner variant="error" title="Failed to load dashboard data">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <SecondaryButton size="sm" variant="outline" onClick={() => loadDashboard(page)}>
              Retry
            </SecondaryButton>
          </div>
        </AlertBanner>
      )}

      {/* Dashboard Statistics */}
      <section aria-label="Dashboard Statistics">
        {loading && !stats ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <LoadingSkeleton key={idx} variant="card" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatisticCard
              title="Total Submissions"
              value={stats?.totalSubmissions ?? 0}
              subtitle="All unit records"
              icon={FileText}
              accent="navy"
            />
            <StatisticCard
              title="Draft Submissions"
              value={stats?.draftSubmissions ?? 0}
              subtitle="In progress"
              icon={FileEdit}
              accent="navy"
            />
            <StatisticCard
              title="Pending Review"
              value={stats?.pendingReview ?? 0}
              subtitle="Submitted & under review"
              icon={Clock}
              accent="gold"
            />
            <StatisticCard
              title="Approved Submissions"
              value={stats?.approvedSubmissions ?? 0}
              subtitle="Cleared for edition"
              icon={CheckCircle2}
              accent="teal"
            />
            <StatisticCard
              title="Changes Requested"
              value={stats?.changesRequested ?? 0}
              subtitle="Needs revision"
              icon={AlertCircle}
              accent="gold"
            />
          </div>
        )}
      </section>

      {/* Quick Actions */}
      <Card title="Quick Actions" subtitle="Jump directly to common submission and account tasks.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <PrimaryButton
            size="md"
            leftIcon={FilePlus2}
            onClick={() => navigate('/user/submissions/new')}
            className="w-full"
          >
            Start New Submission
          </PrimaryButton>
          <SecondaryButton
            size="md"
            variant="teal"
            leftIcon={FolderKanban}
            onClick={() => navigate('/user/submissions')}
            className="w-full"
          >
            View Previous Submissions
          </SecondaryButton>
          <SecondaryButton
            size="md"
            variant="outline"
            leftIcon={UserCog}
            onClick={() => navigate('/user/profile')}
            className="w-full"
          >
            Edit Profile
          </SecondaryButton>
          <SecondaryButton
            size="md"
            variant="outline"
            leftIcon={Activity}
            onClick={() => navigate('/user/submissions?view=progress')}
            className="w-full"
          >
            View Submission Status
          </SecondaryButton>
        </div>
      </Card>

      {/* Notifications */}
      <Card
        title="Notifications"
        subtitle="Status updates for submissions received, editorial reviews, approvals, and revision requests."
        action={
          <div className="flex items-center gap-2">
            <StatusBadge variant={unreadCount > 0 ? 'warning' : 'neutral'}>
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{unreadCount} Unread</span>
            </StatusBadge>
            {unreadCount > 0 && (
              <SecondaryButton
                size="sm"
                variant="outline"
                leftIcon={CheckCheck}
                onClick={handleMarkAllRead}
              >
                Mark all read
              </SecondaryButton>
            )}
          </div>
        }
      >
        {notifications.length === 0 ? (
          <p className="text-sm text-slate-600">
            No notifications yet. You will be alerted here when your submission status changes.
          </p>
        ) : (
          <ul className="space-y-3" data-testid="user-notifications-list">
            {notifications.map((item) => {
              const badgeVariant =
                item.type === 'APPROVED'
                  ? 'success'
                  : item.type === 'REJECTED'
                    ? 'error'
                    : item.type === 'CHANGES_REQUESTED'
                      ? 'warning'
                      : 'info';
              return (
                <li
                  key={item._id}
                  className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3.5 text-sm ${
                    item.isRead
                      ? 'border-slate-200 bg-white'
                      : 'border-tce-primary/30 bg-sky-50/40'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge variant={badgeVariant}>{item.title}</StatusBadge>
                      {!item.isRead && (
                        <span className="inline-block h-2 w-2 rounded-full bg-tce-primary" />
                      )}
                      <span className="text-xs text-slate-500">{formatDate(item.createdAt)}</span>
                    </div>
                    <p className="text-tce-text">{item.message}</p>
                    {item.remarks && (
                      <p className="text-xs font-medium text-slate-700">
                        Remarks: {item.remarks}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {item.submissionId && (
                      <SecondaryButton
                        size="sm"
                        variant="outline"
                        leftIcon={Eye}
                        onClick={() => navigate(`/user/submissions/${item.submissionId}`)}
                      >
                        View
                      </SecondaryButton>
                    )}
                    {!item.isRead && (
                      <SecondaryButton
                        size="sm"
                        variant="teal"
                        onClick={() => handleMarkNotificationRead(item._id)}
                      >
                        Mark Read
                      </SecondaryButton>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Submission Progress */}
      <Card
        title="Submission Progress"
        subtitle="Track workflow stages from Draft through Approved (Rejected submissions are highlighted separately)."
      >
        {loading ? (
          <LoadingSkeleton variant="card" />
        ) : submissions.length === 0 ? (
          <p className="text-sm text-slate-600">
            Create your first submission to monitor its review stages here.
          </p>
        ) : (
          <div className="space-y-4">
            {submissions.slice(0, 3).map((submission) => (
              <SubmissionProgressCard key={submission._id} submission={submission} />
            ))}
          </div>
        )}
      </Card>

      {/* Recent Submissions Table */}
      <Card
        title="Recent Submissions"
        subtitle="Showing your department's submissions in reverse chronological order."
      >
        <DataTable
          columns={columns}
          data={submissions}
          isLoading={loading}
          caption="Recent department submissions"
          emptyTitle="No submissions created yet"
          emptyDescription="Start your first Annual Newsletter 2026 submission to track its validation and review progress."
          emptyAction={
            <PrimaryButton leftIcon={FilePlus2} onClick={() => navigate('/user/submissions/new')}>
              Start New Submission
            </PrimaryButton>
          }
        />

        {!loading && pagination.totalItems > 0 && (
          <Pagination
            currentPage={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            pageSize={pagination.limit}
            onPageChange={(nextPage) => setPage(nextPage)}
            className="mt-4"
          />
        )}
      </Card>
    </div>
  );
}
