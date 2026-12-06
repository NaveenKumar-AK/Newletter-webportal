import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldBan,
} from 'lucide-react';
import { Card } from '../../components/common/Card.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { AlertBanner } from '../../components/common/AlertBanner.jsx';
import { FormInput } from '../../components/forms/FormInput.jsx';
import { SelectDropdown } from '../../components/forms/SelectDropdown.jsx';
import { SecondaryButton } from '../../components/ui/SecondaryButton.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog.jsx';
import { DESIGNATED_PERSON_OPTIONS } from '../../constants/categories.js';
import {
  fetchAdminUsers,
  updateAdminUserStatus,
} from '../../services/admin.service.js';
import { formatDisplayDate } from '../../utils/formatters.js';
import { notify } from '../../utils/toast.js';

const CATEGORY_FILTER_OPTIONS = [
  { value: 'ALL', label: 'All Categories' },
  ...DESIGNATED_PERSON_OPTIONS,
];

const ACCOUNT_STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Account Statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'SUSPENDED', label: 'Suspended' },
];

export function AdminDepartmentsPage() {
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, totalItems: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingStatusChange, setPendingStatusChange] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminUsers({
        role: 'USER',
        search: search.trim() || undefined,
        designatedCategory: categoryFilter !== 'ALL' ? categoryFilter : undefined,
        accountStatus: statusFilter !== 'ALL' ? statusFilter : undefined,
        page,
        limit: 10,
      });
      setUsers(res?.data?.users || []);
      if (res?.data?.pagination) {
        setPagination(res.data.pagination);
      }
    } catch (err) {
      setError(err.normalizedMessage || 'Unable to load registered departments.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter, page]);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  const handleConfirmStatusUpdate = async () => {
    if (!pendingStatusChange) return;
    setUpdatingStatus(true);
    try {
      const { user, nextStatus } = pendingStatusChange;
      await updateAdminUserStatus(user._id, nextStatus);
      setUsers((prev) =>
        prev.map((row) =>
          row._id === user._id ? { ...row, accountStatus: nextStatus } : row,
        ),
      );
      notify.success(`Account status updated to ${nextStatus}`);
      setPendingStatusChange(null);
    } catch (err) {
      notify.error(err.normalizedMessage || 'Failed to update account status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const columns = [
    {
      key: 'departmentUnitName',
      header: 'Department / Unit Name',
      render: (row) => (
        <div>
          <p className="font-medium text-tce-text">{row.departmentUnitName}</p>
          <p className="text-xs text-slate-500">{row.designatedCategory}</p>
        </div>
      ),
    },
    {
      key: 'inChargeName',
      header: 'In-charge Name',
      render: (row) => <span className="font-medium text-tce-primary">{row.inChargeName}</span>,
    },
    {
      key: 'officialEmail',
      header: 'Official Email',
      render: (row) => <span className="text-xs text-slate-600">{row.officialEmail}</span>,
    },
    {
      key: 'designation',
      header: 'Designation',
      render: (row) => <span className="text-slate-700">{row.designation}</span>,
    },
    {
      key: 'createdAt',
      header: 'Registration Date',
      render: (row) => (
        <span className="text-xs text-slate-600">{formatDisplayDate(row.createdAt)}</span>
      ),
    },
    {
      key: 'accountStatus',
      header: 'Account Status',
      render: (row) => (
        <StatusBadge variant={row.accountStatus === 'ACTIVE' ? 'success' : 'error'}>
          {row.accountStatus}
        </StatusBadge>
      ),
    },
    {
      key: 'submissionCount',
      header: 'Submissions',
      align: 'center',
      render: (row) => (
        <span className="inline-flex min-w-[1.75rem] items-center justify-center rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-tce-primary">
          {row.submissionCount ?? 0}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (row) => {
        const isActive = row.accountStatus === 'ACTIVE';
        const nextStatus = isActive ? 'SUSPENDED' : 'ACTIVE';
        return (
          <SecondaryButton
            size="sm"
            variant="outline"
            leftIcon={isActive ? ShieldBan : CheckCircle2}
            onClick={() => setPendingStatusChange({ user: row, nextStatus })}
          >
            {isActive ? 'Suspend' : 'Activate'}
          </SecondaryButton>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <Card
        title="Registered Departments & Units"
        subtitle="Inspect registered departmental coordinators, submission counts, and account statuses."
        action={
          <div className="flex items-center gap-2">
            <StatusBadge variant="info">
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{pagination.totalItems} Registered</span>
            </StatusBadge>
            <SecondaryButton
              size="sm"
              variant="outline"
              leftIcon={RefreshCw}
              onClick={loadDepartments}
            >
              Refresh
            </SecondaryButton>
          </div>
        }
      >
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <FormInput
            label="Search Departments"
            leftIcon={Search}
            placeholder="Department, in-charge, or email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <SelectDropdown
            label="Designated Category"
            options={CATEGORY_FILTER_OPTIONS}
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
          />
          <SelectDropdown
            label="Account Status"
            options={ACCOUNT_STATUS_OPTIONS}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          />
        </div>

        {error && (
          <AlertBanner variant="error" title="Error Loading Departments" className="mb-4">
            {error}
          </AlertBanner>
        )}

        <DataTable
          columns={columns}
          data={users}
          isLoading={loading}
          emptyTitle="No matching departments found"
          emptyDescription="Adjust your search term or filter criteria to inspect registered departments."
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

      <ConfirmationDialog
        isOpen={Boolean(pendingStatusChange)}
        onClose={() => {
          if (!updatingStatus) setPendingStatusChange(null);
        }}
        isLoading={updatingStatus}
        title={
          pendingStatusChange?.nextStatus === 'SUSPENDED'
            ? 'Suspend Department Account?'
            : 'Activate Department Account?'
        }
        message={
          pendingStatusChange
            ? `Are you sure you want to change ${pendingStatusChange.user.departmentUnitName} (${pendingStatusChange.user.officialEmail}) to ${pendingStatusChange.nextStatus}?`
            : ''
        }
        confirmLabel={
          pendingStatusChange?.nextStatus === 'SUSPENDED' ? 'Suspend Account' : 'Activate Account'
        }
        variant={pendingStatusChange?.nextStatus === 'SUSPENDED' ? 'danger' : 'primary'}
        onConfirm={handleConfirmStatusUpdate}
      />
    </div>
  );
}
