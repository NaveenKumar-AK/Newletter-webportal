import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  NestedChartsPanel,
  NestedDocumentsPanel,
} from '../src/components/submissions/NestedAttachments.jsx';
import * as submissionService from '../src/services/submission.service.js';

vi.mock('../src/services/submission.service.js', () => ({
  uploadNestedDocument: vi.fn(),
  removeNestedDocument: vi.fn(),
  addNestedChart: vi.fn(),
  removeNestedChart: vi.fn(),
  fetchDocumentDownloadInfo: vi.fn(),
  inspectPhotographFile: vi.fn(),
  uploadNestedPhotograph: vi.fn(),
  updateNestedPhotograph: vi.fn(),
  removeNestedPhotograph: vi.fn(),
}));

function EventAttachmentsHarness() {
  const [documents, setDocuments] = useState([]);
  const [charts, setCharts] = useState([]);

  return (
    <div className="space-y-4">
      <NestedDocumentsPanel
        submissionId="sub1"
        parentType="events"
        parentId="ev1"
        heading="C. Related Documents"
        documents={documents}
        onDocumentsChange={setDocuments}
      />
      <NestedChartsPanel
        submissionId="sub1"
        parentType="events"
        parentId="ev1"
        heading="D. Event Charts and Graphs"
        charts={charts}
        onChartsChange={setCharts}
      />
    </div>
  );
}

describe('Module 10: Nested Event/Achievement Documents & Optional Charts UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates and uploads related documents, supports download/remove, and excludes removed fields', async () => {
    const user = userEvent.setup();
    submissionService.uploadNestedDocument.mockResolvedValue({
      success: true,
      data: {
        document: {
          _id: 'doc1',
          title: 'Event Summary',
          originalFileName: 'event-report.docx',
          fileUrl: '/api/documents/file/grid1',
          publicId: 'grid1',
          fileSize: 45000,
          pageCount: 1,
          isA4Size: true,
          warnings: [],
        },
      },
    });
    submissionService.fetchDocumentDownloadInfo.mockResolvedValue({
      success: true,
      data: {
        download: {
          fileUrl: '/api/documents/file/grid1?download=1',
        },
      },
    });
    submissionService.removeNestedDocument.mockResolvedValue({ success: true });

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    render(<EventAttachmentsHarness />);

    // Supporting data classification, Value, Unit, Legend, Units must NOT appear
    expect(screen.queryByLabelText(/supporting data/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^value/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^units?/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^legend/i)).not.toBeInTheDocument();

    // Reject unsupported file client-side
    const docInput = screen.getByLabelText(/upload c\. related documents/i);
    const badFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(docInput, { target: { files: [badFile] } });
    expect(await screen.findByText(/accepted formats: \.docx, \.xlsx, \.xls, or \.pdf/i)).toBeInTheDocument();
    expect(submissionService.uploadNestedDocument).not.toHaveBeenCalled();

    // Valid .docx upload
    const docxFile = new File(['PK\x03\x04'], 'event-report.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    fireEvent.change(docInput, { target: { files: [docxFile] } });
    expect(await screen.findByText(/event-report\.docx/i)).toBeInTheDocument();

    // Download
    await user.click(screen.getByRole('button', { name: /download/i }));
    await waitFor(() => {
      expect(submissionService.fetchDocumentDownloadInfo).toHaveBeenCalledWith(
        'sub1',
        'document',
        'doc1',
        { parentType: 'events', parentId: 'ev1' },
      );
      expect(openSpy).toHaveBeenCalled();
    });

    // Remove
    await user.click(screen.getByRole('button', { name: /^remove$/i }));
    await waitFor(() => {
      expect(submissionService.removeNestedDocument).toHaveBeenCalledWith(
        'events',
        'sub1',
        'ev1',
        'doc1',
      );
    });

    openSpy.mockRestore();
  });

  it('adds optional charts without requiring units, legend, or mandatory Excel file', async () => {
    const user = userEvent.setup();
    submissionService.addNestedChart.mockResolvedValue({
      success: true,
      data: {
        chart: {
          _id: 'c1',
          chartType: 'Line Graph',
          chartTitle: 'Attendance Trend',
          reportingPeriod: 'Jan 2026 – Dec 2026',
          verifiedSource: 'IQAC',
          oneLineTakeaway: 'Attendance rose 30% in 2026.',
          excelFile: null,
        },
      },
    });

    render(<EventAttachmentsHarness />);

    await user.selectOptions(screen.getByLabelText(/^chart type/i), 'Line Graph');
    await user.type(screen.getByLabelText(/chart title/i), 'Attendance Trend');
    await user.type(screen.getByLabelText(/reporting period/i), 'Jan 2026 – Dec 2026');
    await user.type(screen.getByLabelText(/verified source/i), 'IQAC');
    await user.type(
      screen.getByLabelText(/key takeaway/i),
      'Attendance rose 30% in 2026.',
    );

    await user.click(screen.getByRole('button', { name: /add chart/i }));
    expect(await screen.findByText('Attendance Trend')).toBeInTheDocument();
  });
});
