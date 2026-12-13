import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock3, FileCheck2, FilePenLine, RefreshCw, XCircle } from 'lucide-react';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { Card } from '../../components/common/Card.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { SecondaryButton } from '../../components/ui/SecondaryButton.jsx';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { fetchSectorStats, fetchSectorSubmissions } from '../../services/sector.service.js';
import { formatDisplayDate } from '../../utils/formatters.js';

const STAT_CARDS = [
  { key: 'totalSubmissions', label: 'Assigned to Sector', icon: FileCheck2, color: 'text-tce-primary' },
  { key: 'awaitingVerification', label: 'Awaiting Verification', icon: Clock3, color: 'text-amber-700' },
  { key: 'underReview', label: 'Under Review', icon: FilePenLine, color: 'text-sky-700' },
  { key: 'forwardedToAdmin', label: 'Forwarded to Admin', icon: CheckCircle2, color: 'text-emerald-700' },
  { key: 'changesRequested', label: 'Changes Requested', icon: RefreshCw, color: 'text-orange-700' },
  { key: 'rejected', label: 'Rejected', icon: XCircle, color: 'text-rose-700' },
];

export function SectorAdminDashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [pendingSubmissions, setPendingSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statsResponse, submissionsResponse, pendingResponse] = await Promise.all([
        fetchSectorStats(),
        fetchSectorSubmissions({ page: 1, limit: 8 }),
        fetchSectorSubmissions({
          status: 'PENDING_SECTOR_VERIFICATION',
          page: 1,
          limit: 100,
        }),
      ]);
      const pendingPages = pendingResponse?.data?.pagination?.totalPages || 1;
      const remainingPendingPages = await Promise.all(
        Array.from({ length: Math.max(0, pendingPages - 1) }, (_, index) =>
          fetchSectorSubmissions({
            status: 'PENDING_SECTOR_VERIFICATION',
            page: index + 2,
            limit: 100,
          }),
        ),
      );
      setStats(statsResponse?.data?.stats || null);
      setSubmissions(submissionsResponse?.data?.submissions || []);
      setPendingSubmissions([
        ...(pendingResponse?.data?.submissions || []),
        ...remainingPendingPages.flatMap((response) => response?.data?.submissions || []),
      ]);
    } catch (requestError) {
      setError(requestError.normalizedMessage || 'Unable to load your sector dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  if (loading) return <LoadingSkeleton variant="card" lines={6} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-tce-secondary">{user?.designatedCategory}</p>
          <h1 className="mt-1 text-2xl font-bold text-tce-primary">Sector Review Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">Review submissions assigned only to your sector.</p>
        </div>
        <SecondaryButton size="sm" variant="outline" leftIcon={RefreshCw} onClick={loadDashboard}>
          Refresh
        </SecondaryButton>
      </div>

      {error && <AlertBanner variant="error" title="Dashboard unavailable">{error}</AlertBanner>}

      {stats && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STAT_CARDS.map(({ key, label, icon: Icon, color }) => (
            <Card key={key} className="p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm text-slate-600">{label}</p>
                  <p className="mt-1 text-2xl font-bold text-tce-primary">{stats[key] ?? 0}</p>
                </div>
                <Icon className={`h-6 w-6 ${color}`} aria-hidden="true" />
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card
        title="Pending Verification"
        subtitle={`${stats?.awaitingVerification ?? pendingSubmissions.length} newsletter(s) awaiting your review.`}
      >
        {pendingSubmissions.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No newsletters are awaiting verification.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-3">Newsletter</th>
                  <th className="px-3 py-3">Submitted by</th>
                  <th className="px-3 py-3">Submitted</th>
                  <th className="px-3 py-3">Sector</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingSubmissions.map((submission) => (
                  <tr key={submission._id}>
                    <td className="px-3 py-3 font-medium text-tce-primary">
                      {submission.title || submission.departmentUnit}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {submission.userId?.inChargeName || submission.inChargeName || '—'}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {formatDisplayDate(submission.submittedAt, '—')}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{submission.designatedCategory}</td>
                    <td className="px-3 py-3"><StatusBadge status={submission.submissionStatus} /></td>
                    <td className="px-3 py-3 text-right">
                      <Link
                        className="font-medium text-tce-secondary hover:underline"
                        to={`/sector/submissions/${submission._id}`}
                      >
                        Review
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Recent Assigned Submissions" subtitle="Status and submission date are updated from the live database.">
        {submissions.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No submissions have been assigned to your sector.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-3">Newsletter</th>
                  <th className="px-3 py-3">Department</th>
                  <th className="px-3 py-3">Submitted</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {submissions.map((submission) => (
                  <tr key={submission._id}>
                    <td className="px-3 py-3 font-medium text-tce-primary">{submission.title || submission.departmentUnit}</td>
                    <td className="px-3 py-3 text-slate-600">{submission.departmentUnit}</td>
                    <td className="px-3 py-3 text-slate-600">{formatDisplayDate(submission.submittedAt, '—')}</td>
                    <td className="px-3 py-3"><StatusBadge status={submission.submissionStatus} /></td>
                    <td className="px-3 py-3 text-right">
                      <Link className="font-medium text-tce-secondary hover:underline" to={`/sector/submissions/${submission._id}`}>
                        Review
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
