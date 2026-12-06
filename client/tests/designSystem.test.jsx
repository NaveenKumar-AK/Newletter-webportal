import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import {
  Navbar,
  Sidebar,
  MobileNav,
  Footer,
  PrimaryButton,
  SecondaryButton,
  FormInput,
  FormTextarea,
  SelectDropdown,
  FileUpload,
  StatisticCard,
  StatusBadge,
  ProgressIndicator,
  Modal,
  ConfirmationDialog,
  ToastProvider,
  LoadingSkeleton,
  EmptyState,
  DataTable,
  Pagination,
} from '../src/components/index.js';
import { notify } from '../src/utils/toast.js';

describe('Module 03: Design System & Reusable UI Components', () => {
  it('renders Navbar, collapsible Sidebar, MobileNav, and Footer with TCE brand identity', async () => {
    const user = userEvent.setup();
    const onToggleSidebar = vi.fn();
    const onOpenMobileMenu = vi.fn();
    const onCloseMobile = vi.fn();

    render(
      <MemoryRouter>
        <Navbar
          onOpenMobileMenu={onOpenMobileMenu}
          isSidebarCollapsed={false}
          onToggleSidebar={onToggleSidebar}
        />
        <Sidebar collapsed={false} />
        <MobileNav isOpen={true} onClose={onCloseMobile} />
        <Footer />
      </MemoryRouter>,
    );

    expect(screen.getByText('Thiagarajar College of Engineering')).toBeInTheDocument();
    expect(screen.getByText('TCE Annual Newsletter 2026')).toBeInTheDocument();
    expect(screen.getByText('Content Submission Portal')).toBeInTheDocument();
    expect(
      screen.getByText('Thiagarajar College of Engineering, Madurai — Annual Newsletter 2026'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /collapse sidebar/i }));
    expect(onToggleSidebar).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /open navigation menu/i }));
    expect(onOpenMobileMenu).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCloseMobile).toHaveBeenCalledTimes(1);
  });

  it('renders PrimaryButton and SecondaryButton with loading and disabled states', async () => {
    const user = userEvent.setup();
    const onPrimary = vi.fn();
    const onSecondary = vi.fn();

    render(
      <div>
        <PrimaryButton onClick={onPrimary}>Save Draft</PrimaryButton>
        <PrimaryButton isLoading>Submitting</PrimaryButton>
        <SecondaryButton variant="teal" onClick={onSecondary}>
          Review
        </SecondaryButton>
      </div>,
    );

    await user.click(screen.getByRole('button', { name: 'Save Draft' }));
    expect(onPrimary).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Submitting' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Review' }));
    expect(onSecondary).toHaveBeenCalledTimes(1);
  });

  it('renders FormInput, FormTextarea with live word counter, SelectDropdown, and FileUpload', async () => {
    const user = userEvent.setup();
    const onFilesChange = vi.fn();

    render(
      <div>
        <FormInput label="Department Name" required error="Department is required" />
        <FormTextarea
          label="Year at a Glance"
          showWordCount
          minWords={50}
          maxWords={70}
          defaultValue="One two three four"
        />
        <SelectDropdown
          label="Designated Category"
          options={['Registrar', 'Dean Academics']}
        />
        <FileUpload
          label="Upload Photograph"
          accept=".jpg,.png"
          maxFiles={1}
          maxSizeBytes={1024 * 1024}
          onFilesChange={onFilesChange}
        />
      </div>,
    );

    const input = screen.getByLabelText(/department name/i);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Department is required');

    const textarea = screen.getByLabelText(/year at a glance/i);
    expect(screen.getByText(/4 words \(50–70 required\)/i)).toBeInTheDocument();
    await user.type(textarea, ' five six');
    expect(screen.getByText(/6 words \(50–70 required\)/i)).toBeInTheDocument();

    const select = screen.getByLabelText(/designated category/i);
    await user.selectOptions(select, 'Registrar');
    expect(select).toHaveValue('Registrar');

    const fileInput = document.querySelector('input[type="file"]');
    const validFile = new File(['hello'], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [validFile] } });
    expect(onFilesChange).toHaveBeenCalledWith([validFile]);
    expect(screen.getByText('photo.jpg')).toBeInTheDocument();

    // Oversized file triggers clear validation error
    const bigBuffer = new Uint8Array(1024 * 1024 + 500);
    const bigFile = new File([bigBuffer], 'huge.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [bigFile] } });
    expect(screen.getByText(/exceeds the maximum/i)).toBeInTheDocument();
  });

  it('renders StatisticCard, StatusBadge, ProgressIndicator, LoadingSkeleton, and EmptyState', () => {
    render(
      <div>
        <StatisticCard title="Total Submissions" value={24} subtitle="18 categories" accent="gold" />
        <StatusBadge status="CHANGES_REQUESTED" />
        <StatusBadge status="APPROVED" />
        <ProgressIndicator value={3} max={4} label="Completion" />
        <ProgressIndicator steps={['Draft', 'Submitted', 'Final Approval']} currentStep={1} />
        <LoadingSkeleton variant="card" />
        <EmptyState title="Nothing yet" description="Create your first submission." />
      </div>,
    );

    expect(screen.getByText('Total Submissions')).toBeInTheDocument();
    expect(screen.getByText('24')).toBeInTheDocument();
    expect(screen.getByText('Changes Requested')).toBeInTheDocument();
    expect(screen.getByText('Approved')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByText('Submitted')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading card' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Nothing yet')).toBeInTheDocument();
  });

  it('supports Modal Escape closing, ConfirmationDialog actions, DataTable, Pagination, and Toast notifications', async () => {
    const user = userEvent.setup();
    const onCloseModal = vi.fn();
    const onConfirm = vi.fn();
    const onRowClick = vi.fn();
    const onPageChange = vi.fn();

    const columns = [
      { key: 'unit', header: 'Unit' },
      {
        key: 'status',
        header: 'Status',
        render: (row) => <StatusBadge status={row.status} />,
      },
    ];
    const rows = [{ _id: '1', unit: 'CSE', status: 'SUBMITTED' }];

    render(
      <div>
        <ToastProvider />
        <Modal isOpen={true} onClose={onCloseModal} title="Preview Submission">
          <p>Modal content</p>
        </Modal>
        <ConfirmationDialog
          isOpen={true}
          onClose={onCloseModal}
          onConfirm={onConfirm}
          title="Delete Draft?"
          message="This cannot be undone."
          variant="danger"
          confirmLabel="Delete"
        />
        <DataTable columns={columns} data={rows} onRowClick={onRowClick} />
        <Pagination currentPage={2} totalPages={5} totalItems={50} pageSize={10} onPageChange={onPageChange} />
      </div>,
    );

    expect(screen.getByText('Preview Submission')).toBeInTheDocument();
    expect(screen.getByText('Delete Draft?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCloseModal).toHaveBeenCalled();

    await user.click(screen.getByText('CSE'));
    expect(onRowClick).toHaveBeenCalledWith(rows[0]);

    expect(screen.getByText('Showing 11–20 of 50 results')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(3);

    expect(typeof notify.success).toBe('function');
    expect(typeof notify.error).toBe('function');
  });
});
