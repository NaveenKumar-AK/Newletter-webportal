import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, FileEdit, FilePlus2, Pencil } from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { PrimaryButton } from '../../components/ui/PrimaryButton.jsx';
import { SecondaryButton } from '../../components/ui/SecondaryButton.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { SelectDropdown } from '../../components/forms/SelectDropdown.jsx';
import { SubmissionProgressCard } from '../../components/submissions/SubmissionProgressCard.jsx';
import { fetchMySubmissions } from '../../services/submission.service.js';

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: 'Draft' },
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
];

export function MySubmissionsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialView = searchParams.get('view') === 'progress' ? 'progress' : 'table';

  const [viewMode, setViewMode] = useState(initialView);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [submissions, setSubmissions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, totalItems: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchMySubmissions({ page, limit: 10, status: statusFilter });
      setSubmissions(response?.data?.submissions || []);
      if (response?.data?.pagination) {
        setPagination(response.data.pagination);
      }
    } catch (err) {
      setError(err.normalizedMessage || 'Unable to load your submissions.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadList();
  }, [loadList]);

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
    { key: 'departmentUnit', header: 'Department' },
    {
      key: 'submittedAt',
      header: 'Submission Date',
      render: (row) =>
        row.submittedAt ? new Date(row.submittedAt).toLocaleDateString('en-IN') : 'Not submitted',
    },
    {
      key: 'submissionStatus',
      header: 'Status',
      render: (row) => <StatusBadge status={row.submissionStatus} />,
    },
    {
      key: 'updatedAt',
      header: 'Last Updated',
      render: (row) => new Date(row.updatedAt).toLocaleDateString('en-IN'),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (row) => (
        <div className="flex flex-wrap justify-end gap-1.5">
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
      <Card
        title="My Submissions"
        subtitle="View, track, and manage all newsletter submissions created by your unit."
        action={
          <PrimaryButton leftIcon={FilePlus2} onClick={() => navigate('/user/submissions/new')}>
            New Submission
          </PrimaryButton>
        }
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="w-full sm:w-64">
            <SelectDropdown
              label="Filter by Status"
              placeholder="All statuses"
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="flex items-center gap-2">
            <SecondaryButton
              size="sm"
              variant={viewMode === 'table' ? 'teal' : 'outline'}
              onClick={() => setViewMode('table')}
            >
              Table View
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              variant={viewMode === 'progress' ? 'teal' : 'outline'}
              onClick={() => setViewMode('progress')}
            >
              Progress View
            </SecondaryButton>
          </div>
        </div>
      </Card>

      {error && (
        <AlertBanner variant="error" title="Error loading submissions">
          {error}
        </AlertBanner>
      )}

      {viewMode === 'progress' ? (
        <div className="space-y-4">
          {submissions.map((item) => (
            <SubmissionProgressCard key={item._id} submission={item} />
          ))}
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={submissions}
          isLoading={loading}
          emptyTitle="No submissions match your filter"
          emptyDescription="Create a new submission draft or clear your status filter."
          emptyAction={
            <PrimaryButton leftIcon={FilePlus2} onClick={() => navigate('/user/submissions/new')}>
              Start New Submission
            </PrimaryButton>
          }
        />
      )}

      {!loading && pagination.totalItems > 0 && (
        <Pagination
          currentPage={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          pageSize={pagination.limit}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}
