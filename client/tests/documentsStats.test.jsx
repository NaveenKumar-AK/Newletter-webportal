import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DocumentsAndStatsSection } from '../src/components/submissions/DocumentsAndStatsSection.jsx';
import * as submissionService from '../src/services/submission.service.js';

vi.mock('../src/services/submission.service.js', () => ({
  uploadWordDocument: vi.fn(),
  removeWordDocument: vi.fn(),
  updateSupportingDataOption: vi.fn(),
  addStatisticalRow: vi.fn(),
  removeStatisticalRow: vi.fn(),
  uploadStatisticalFile: vi.fn(),
  removeStatisticalFile: vi.fn(),
  addChartEntry: vi.fn(),
  removeChartEntry: vi.fn(),
  fetchDocumentDownloadInfo: vi.fn(),
}));

function DocsHarness() {
  const [wordDocument, setWordDocument] = useState(null);
  const [supportingDataOption, setSupportingDataOption] = useState('None');
  const [statisticalTables, setStatisticalTables] = useState([]);
  const [statisticalFile, setStatisticalFile] = useState(null);
  const [chartEntries, setChartEntries] = useState([]);

  return (
    <DocumentsAndStatsSection
      submissionId="sub1"
      wordDocument={wordDocument}
      onWordDocumentChange={setWordDocument}
      supportingDataOption={supportingDataOption}
      onSupportingDataOptionChange={setSupportingDataOption}
      statisticalTables={statisticalTables}
      onStatisticalTablesChange={setStatisticalTables}
      statisticalFile={statisticalFile}
      onStatisticalFileChange={setStatisticalFile}
      chartEntries={chartEntries}
      onChartEntriesChange={setChartEntries}
    />
  );
}

describe('Module 10: Documents, Supporting Data Dropdown, Statistics & Charts UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates and uploads .docx Word document, supports download/remove, and preserves None dropdown', async () => {
    const user = userEvent.setup();
    submissionService.uploadWordDocument.mockResolvedValue({
      success: true,
      data: {
        wordDocument: {
          originalFileName: 'cse-newsletter.docx',
          fileUrl: 'https://res.cloudinary.com/demo/raw/upload/cse-newsletter.docx',
          publicId: 'tce/cse-newsletter.docx',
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
          fileUrl: 'https://res.cloudinary.com/demo/raw/upload/cse-newsletter.docx',
        },
      },
    });
    submissionService.removeWordDocument.mockResolvedValue({ success: true });

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    render(<DocsHarness />);

    // Supporting data dropdown strictly preserves "None"
    const supportingSelect = screen.getByLabelText(/supporting data/i);
    expect(supportingSelect).toHaveValue('None');
    expect(supportingSelect.querySelectorAll('option')).toHaveLength(1);

    // Reject non-.docx file client-side
    const wordInput = screen.getByLabelText(/upload word document/i);
    const pdfFile = new File(['%PDF'], 'bad.pdf', { type: 'application/pdf' });
    fireEvent.change(wordInput, { target: { files: [pdfFile] } });
    expect(await screen.findByText(/only \.docx word documents are accepted/i)).toBeInTheDocument();
    expect(submissionService.uploadWordDocument).not.toHaveBeenCalled();

    // Valid .docx upload
    const docxFile = new File(['PK\x03\x04'], 'cse-newsletter.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    fireEvent.change(wordInput, { target: { files: [docxFile] } });
    expect(await screen.findByText('cse-newsletter.docx')).toBeInTheDocument();

    // Download Preview
    await user.click(screen.getByRole('button', { name: /download preview/i }));
    await waitFor(() => {
      expect(openSpy).toHaveBeenCalledWith(
        'https://res.cloudinary.com/demo/raw/upload/cse-newsletter.docx',
        '_blank',
        'noopener,noreferrer',
      );
    });

    // Remove Document with confirmation
    await user.click(screen.getByRole('button', { name: /remove document/i }));
    await user.click(screen.getAllByRole('button', { name: /remove document/i }).at(-1));
    await waitFor(() => {
      expect(submissionService.removeWordDocument).toHaveBeenCalledWith('sub1');
    });

    openSpy.mockRestore();
  });

  it('adds statistical table entries with suggested indicators and uploads Chart Excel source', async () => {
    const user = userEvent.setup();
    submissionService.addStatisticalRow.mockResolvedValue({
      success: true,
      data: {
        row: {
          _id: 'r1',
          tableTitle: 'Department Metrics 2026',
          reportingPeriod: 'Jan 2026 – Dec 2026',
          indicator: 'Workshops / Guest Lectures',
          value: '18',
          unit: 'Events',
          verifiedSource: 'Department IQAC Register',
        },
      },
    });
    submissionService.addChartEntry.mockResolvedValue({
      success: true,
      data: {
        chart: {
          _id: 'c1',
          chartType: 'Line Graph',
          chartTitle: 'Research Grants Trend',
          reportingPeriod: '2024–2026',
          units: 'Lakhs INR',
          legend: 'DST, AICTE',
          verifiedSource: 'R&D Cell',
          oneLineTakeaway: 'Grant funding rose 30% in 2026.',
          excelFile: {
            originalFileName: 'grants.xlsx',
            fileSize: 18000,
          },
        },
      },
    });

    render(<DocsHarness />);

    // Click suggested indicator chip & submit statistical row
    await user.click(screen.getByRole('button', { name: 'Workshops / Guest Lectures' }));
    await user.type(screen.getByLabelText(/^table title/i), 'Department Metrics 2026');
    await user.type(screen.getAllByLabelText(/^reporting period/i)[0], 'Jan 2026 – Dec 2026');
    await user.type(screen.getByLabelText(/^value/i), '18');
    await user.type(screen.getAllByLabelText(/^unit/i)[0], 'Events');
    await user.type(screen.getAllByLabelText(/^verified source/i)[0], 'Department IQAC Register');

    await user.click(screen.getByRole('button', { name: /add statistical entry/i }));
    expect(await screen.findByText('Department Metrics 2026')).toBeInTheDocument();

    // Chart entry with Excel source
    await user.selectOptions(screen.getByLabelText(/^chart type/i), 'Line Graph');
    await user.type(screen.getByLabelText(/^chart title/i), 'Research Grants Trend');
    await user.type(screen.getAllByLabelText(/^reporting period/i)[1], '2024–2026');
    await user.type(screen.getByLabelText(/^units/i), 'Lakhs INR');
    await user.type(screen.getByLabelText(/^legend/i), 'DST, AICTE');
    await user.type(screen.getAllByLabelText(/^verified source/i)[1], 'R&D Cell');
    await user.type(
      screen.getByLabelText(/^one-line takeaway/i),
      'Grant funding rose 30% in 2026.',
    );

    const excelInput = screen.getByLabelText(/upload chart excel file/i);
    const xlsxFile = new File(['PK\x03\x04'], 'grants.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    fireEvent.change(excelInput, { target: { files: [xlsxFile] } });

    await user.click(screen.getByRole('button', { name: /add chart entry/i }));
    expect(await screen.findByText('Research Grants Trend')).toBeInTheDocument();
    expect(screen.getByText('grants.xlsx')).toBeInTheDocument();
  });
});
