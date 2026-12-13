import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, FilterX, RefreshCw, Search } from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { FormInput } from '../../components/forms/FormInput.jsx';
import { SelectDropdown } from '../../components/forms/SelectDropdown.jsx';
import { SecondaryButton } from '../../components/ui/SecondaryButton.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { DESIGNATED_PERSON_OPTIONS } from '../../constants/categories.js';
import { fetchAdminSubmissions } from '../../services/admin.service.js';
import { formatDisplayDate, formatDisplayDateTime } from '../../utils/formatters.js';

const CATEGORY_FILTER_OPTIONS = [
  { value: 'ALL', label: 'All Departments / Categories' },
  ...DESIGNATED_PERSON_OPTIONS,
];

const STATUS_FILTER_OPTIONS = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'PENDING', label: 'Pending Admin Review' },
  { value: 'PENDING_ADMIN_APPROVAL', label: 'Pending Admin Approval' },
  { value: 'PENDING_SECTOR_VERIFICATION', label: 'Pending Sector Verification' },
  { value: 'UNDER_SECTOR_REVIEW', label: 'Under Sector Review' },
  { value: 'CHANGES_REQUESTED_FROM_USER', label: 'Changes Requested from User' },
  { value: 'CHANGES_REQUESTED_BY_ADMIN', label: 'Changes Requested by Admin' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'UNDER_REVIEW', label: 'Under Review' },
  { value: 'CHANGES_REQUESTED', label: 'Changes Requested' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'REJECTED_BY_SECTOR_ADMIN', label: 'Rejected by Sector Administrator' },
  { value: 'REJECTED_BY_ADMIN', label: 'Rejected by Admin' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'DRAFT', label: 'Draft' },
];

export function AdminSubmissionsPage({
  presetStatus = 'ALL',
  title = 'All Submissions',
  subtitle = 'Filter, search, and review departmental newsletter submissions.',
}) {
  const navigate = useNavigate();

  const [submissions, setSubmissions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, totalItems: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState(presetStatus);
  const [submittedDate, setSubmittedDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setStatusFilter(presetStatus);
    setPage(1);
  }, [presetStatus]);

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminSubmissions({
        submissionStatus: statusFilter !== 'ALL' ? statusFilter : undefined,
        designatedCategory: departmentFilter !== 'ALL' ? departmentFilter : undefined,
        submittedDate: submittedDate || undefined,
        search: search.trim() || undefined,
        page,
        limit: 10,
      });
      setSubmissions(res?.data?.submissions || []);
      if (res?.data?.pagination) {
        setPagination(res.data.pagination);
      }
    } catch (err) {
      setError(err.normalizedMessage || 'Unable to load submissions.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, departmentFilter, submittedDate, search, page]);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  const handleResetFilters = () => {
    setSearch('');
    setDepartmentFilter('ALL');
    setStatusFilter(presetStatus);
    setSubmittedDate('');
    setPage(1);
  };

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
        title={title}
        subtitle={subtitle}
        action={
          <div className="flex items-center gap-2">
            <StatusBadge variant="info">{pagination.totalItems} Records</StatusBadge>
            <SecondaryButton
              size="sm"
              variant="outline"
              leftIcon={FilterX}
              onClick={handleResetFilters}
            >
              Reset Filters
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              variant="outline"
              leftIcon={RefreshCw}
              onClick={loadSubmissions}
            >
              Refresh
            </SecondaryButton>
          </div>
        }
      >
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormInput
            label="Search Department or Submission ID"
            leftIcon={Search}
            placeholder="e.g., CSE or #ABC12345..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />

          <SelectDropdown
            label="Department / Category"
            options={CATEGORY_FILTER_OPTIONS}
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setPage(1);
            }}
          />

          <SelectDropdown
            label="Submission Status"
            options={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          />

          <FormInput
            label="Submission Date"
            type="date"
            value={submittedDate}
            onChange={(e) => {
              setSubmittedDate(e.target.value);
              setPage(1);
            }}
          />
        </div>

        {error && (
          <AlertBanner variant="error" title="Error Loading Submissions" className="mb-4">
            {error}
          </AlertBanner>
        )}

        <DataTable
          columns={columns}
          data={submissions}
          isLoading={loading}
          onRowClick={(row) => navigate(`/admin/submissions/${row._id}`)}
          emptyTitle="No submissions match these filters"
          emptyDescription="Try clearing the date, department, or status filters to view submissions."
        />

        <Pagination
          currentPage={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          pageSize={pagination.limit}
          onPageChange={setPage}
          className="mt-4"
        />
      </Card>
    </div>
  );
}
