import React, { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { Card } from '../common/Card.jsx';
import { AlertBanner } from '../common/AlertBanner.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { FormInput } from '../forms/FormInput.jsx';
import { SelectDropdown } from '../forms/SelectDropdown.jsx';
import { PrimaryButton } from '../ui/PrimaryButton.jsx';
import { SecondaryButton } from '../ui/SecondaryButton.jsx';
import { ProgressIndicator } from '../ui/ProgressIndicator.jsx';
import { DataTable } from '../ui/DataTable.jsx';
import { ConfirmationDialog } from '../ui/ConfirmationDialog.jsx';
import {
  CHART_TYPE_OPTIONS,
  SUGGESTED_INDICATORS,
  chartEntryFormSchema,
  statisticalRowFormSchema,
} from '../../validations/submission.validation.js';
import {
  addChartEntry,
  addStatisticalRow,
  fetchDocumentDownloadInfo,
  removeChartEntry,
  removeStatisticalFile,
  removeStatisticalRow,
  removeWordDocument,
  updateSupportingDataOption,
  uploadStatisticalFile,
  uploadWordDocument,
} from '../../services/submission.service.js';
import { resolveApiFileUrl } from '../../services/api.js';
import { notify } from '../../utils/toast.js';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const EXCEL_MIMES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
];
const MAX_DOCX_BYTES = 10 * 1024 * 1024;
const MAX_EXCEL_BYTES = 15 * 1024 * 1024;

function formatKB(bytes) {
  if (!bytes) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function DocumentsAndStatsSection({
  submissionId,
  wordDocument,
  onWordDocumentChange,
  supportingDataOption = 'None',
  onSupportingDataOptionChange,
  statisticalTables = [],
  onStatisticalTablesChange,
  statisticalFile,
  onStatisticalFileChange,
  chartEntries = [],
  onChartEntriesChange,
}) {
  const wordInputRef = useRef(null);
  const statsFileInputRef = useRef(null);
  const chartFileInputRef = useRef(null);

  const [wordProgress, setWordProgress] = useState(0);
  const [wordUploading, setWordUploading] = useState(false);
  const [wordError, setWordError] = useState('');
  const [confirmRemoveWord, setConfirmRemoveWord] = useState(false);

  const [statsFileUploading, setStatsFileUploading] = useState(false);
  const [statsFileProgress, setStatsFileProgress] = useState(0);
  const [statsFileError, setStatsFileError] = useState('');

  const [chartFile, setChartFile] = useState(null);
  const [chartFileError, setChartFileError] = useState('');
  const [chartProgress, setChartProgress] = useState(0);

  const statForm = useForm({
    resolver: zodResolver(statisticalRowFormSchema),
    defaultValues: {
      tableTitle: '',
      reportingPeriod: '',
      indicator: '',
      value: '',
      unit: '',
      verifiedSource: '',
    },
  });

  const chartForm = useForm({
    resolver: zodResolver(chartEntryFormSchema),
    defaultValues: {
      chartType: 'Bar Chart',
      chartTitle: '',
      reportingPeriod: '',
      units: '',
      legend: '',
      verifiedSource: '',
      oneLineTakeaway: '',
    },
  });

  const handleWordUpload = async (file) => {
    if (!file) return;
    setWordError('');

    if (!file.name.toLowerCase().endsWith('.docx')) {
      setWordError('Only .docx Word documents are accepted.');
      return;
    }
    if (file.type && file.type !== DOCX_MIME) {
      setWordError('Invalid MIME type. Please upload a valid .docx Word document.');
      return;
    }
    if (file.size === 0 || file.size > MAX_DOCX_BYTES) {
      setWordError('Word document file size must be under 10 MB.');
      return;
    }

    setWordUploading(true);
    setWordProgress(10);
    try {
      const res = await uploadWordDocument(submissionId, file, (evt) => {
        if (evt.total) {
          setWordProgress(Math.min(99, Math.round((evt.loaded * 100) / evt.total)));
        }
      });
      setWordProgress(100);
      onWordDocumentChange(res?.data?.wordDocument || null);
      notify.success('Word document uploaded successfully');
    } catch (err) {
      setWordProgress(0);
      setWordError(err.normalizedMessage || 'Failed to upload Word document.');
    } finally {
      setWordUploading(false);
    }
  };

  const handleRemoveWord = async () => {
    try {
      await removeWordDocument(submissionId);
      onWordDocumentChange(null);
      setConfirmRemoveWord(false);
      notify.info('Word document removed');
    } catch (err) {
      notify.error(err.normalizedMessage || 'Failed to remove Word document.');
    }
  };

  const handleDownloadPreview = async (assetType, itemId) => {
    try {
      const res = await fetchDocumentDownloadInfo(submissionId, assetType, itemId);
      const url = resolveApiFileUrl(res?.data?.download?.fileUrl);
      if (url && typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      notify.error(err.normalizedMessage || 'Unable to retrieve document download link.');
    }
  };

  const handleSupportingOptionChange = async (value) => {
    try {
      await updateSupportingDataOption(submissionId, value);
      onSupportingDataOptionChange(value);
    } catch (err) {
      notify.error(err.normalizedMessage || 'Unable to update supporting data option.');
    }
  };

  const handleAddStatRow = async (values) => {
    try {
      const res = await addStatisticalRow(submissionId, values);
      const created = res?.data?.row;
      if (created) {
        onStatisticalTablesChange([...statisticalTables, created]);
        statForm.reset({
          tableTitle: '',
          reportingPeriod: '',
          indicator: '',
          value: '',
          unit: '',
          verifiedSource: '',
        });
        notify.success('Statistical entry added');
      }
    } catch (err) {
      notify.error(err.normalizedMessage || 'Unable to add statistical entry.');
    }
  };

  const handleDeleteStatRow = async (rowId) => {
    try {
      await removeStatisticalRow(submissionId, rowId);
      onStatisticalTablesChange(statisticalTables.filter((r) => r._id !== rowId));
      notify.info('Statistical entry removed');
    } catch (err) {
      notify.error(err.normalizedMessage || 'Failed to remove statistical entry.');
    }
  };

  const handleStatsFileUpload = async (file) => {
    if (!file) return;
    setStatsFileError('');
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.docx') && !lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      setStatsFileError('Upload an editable Word (.docx) or Excel (.xlsx, .xls) file.');
      return;
    }
    if (file.size === 0 || file.size > MAX_EXCEL_BYTES) {
      setStatsFileError('Statistical file cannot exceed 15 MB.');
      return;
    }

    setStatsFileUploading(true);
    setStatsFileProgress(10);
    try {
      const res = await uploadStatisticalFile(submissionId, file, (evt) => {
        if (evt.total) {
          setStatsFileProgress(Math.min(99, Math.round((evt.loaded * 100) / evt.total)));
        }
      });
      setStatsFileProgress(100);
      onStatisticalFileChange(res?.data?.statisticalFile || null);
      notify.success('Statistical source file uploaded');
    } catch (err) {
      setStatsFileProgress(0);
      setStatsFileError(err.normalizedMessage || 'Failed to upload statistical source file.');
    } finally {
      setStatsFileUploading(false);
    }
  };

  const handleRemoveStatsFile = async () => {
    try {
      await removeStatisticalFile(submissionId);
      onStatisticalFileChange(null);
      notify.info('Statistical source file removed');
    } catch (err) {
      notify.error(err.normalizedMessage || 'Failed to remove statistical file.');
    }
  };

  const handleChartFileSelect = (file) => {
    setChartFileError('');
    if (!file) {
      setChartFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      setChartFileError('Chart source data must be an editable Excel (.xlsx or .xls) file.');
      setChartFile(null);
      return;
    }
    if (file.type && !EXCEL_MIMES.includes(file.type)) {
      setChartFileError('Invalid Excel MIME type.');
      setChartFile(null);
      return;
    }
    if (file.size === 0 || file.size > MAX_EXCEL_BYTES) {
      setChartFileError('Excel file cannot exceed 15 MB.');
      setChartFile(null);
      return;
    }
    setChartFile(file);
  };

  const handleAddChart = async (values) => {
    setChartFileError('');
    if (!chartFile) {
      setChartFileError('Editable Excel source file (.xlsx or .xls) is required.');
      return;
    }

    const formData = new FormData();
    Object.entries(values).forEach(([k, v]) => formData.append(k, v ?? ''));
    formData.append('file', chartFile);

    setChartProgress(10);
    try {
      const res = await addChartEntry(submissionId, formData, (evt) => {
        if (evt.total) {
          setChartProgress(Math.min(99, Math.round((evt.loaded * 100) / evt.total)));
        }
      });
      setChartProgress(100);
      const created = res?.data?.chart;
      if (created) {
        onChartEntriesChange([...chartEntries, created]);
      }
      setChartFile(null);
      if (chartFileInputRef.current) chartFileInputRef.current.value = '';
      chartForm.reset();
      notify.success('Chart entry and Excel source saved');
    } catch (err) {
      setChartProgress(0);
      setChartFileError(err.normalizedMessage || 'Failed to save chart entry.');
    }
  };

  const handleRemoveChart = async (chartId) => {
    try {
      await removeChartEntry(submissionId, chartId);
      onChartEntriesChange(chartEntries.filter((c) => c._id !== chartId));
      notify.info('Chart entry removed');
    } catch (err) {
      notify.error(err.normalizedMessage || 'Failed to remove chart entry.');
    }
  };

  const statColumns = [
    { key: 'tableTitle', header: 'Table Title' },
    { key: 'indicator', header: 'Indicator' },
    { key: 'value', header: 'Value' },
    { key: 'unit', header: 'Unit' },
    { key: 'reportingPeriod', header: 'Reporting Period' },
    { key: 'verifiedSource', header: 'Verified Source' },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (row) => (
        <SecondaryButton
          size="sm"
          variant="danger"
          leftIcon={Trash2}
          onClick={() => handleDeleteStatRow(row._id)}
        >
          Remove
        </SecondaryButton>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* A. Word Document Upload (.docx) */}
      <Card
        title="A. Unit Word Document (.docx)"
        subtitle="Upload one A4-page Word document (.docx) summarizing your unit submission (max 10 MB)."
      >
        <input
          ref={wordInputRef}
          type="file"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          aria-label="Upload Word Document"
          className="sr-only"
          onChange={(e) => {
            handleWordUpload(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {wordError && (
          <div className="mb-4">
            <AlertBanner variant="error" title="Invalid Word Document">
              {wordError}
            </AlertBanner>
          </div>
        )}

        {wordUploading && (
          <div className="mb-4">
            <ProgressIndicator value={wordProgress} label="Uploading Word document" />
          </div>
        )}

        {wordDocument ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-tce-background/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-tce-primary/10 text-tce-primary">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-tce-primary">
                    {wordDocument.originalFileName}
                  </p>
                  <p className="text-xs text-slate-600">
                    {formatKB(wordDocument.fileSize)}
                    {wordDocument.pageCount ? ` • ${wordDocument.pageCount} page(s)` : ''}
                    {wordDocument.isA4Size === true ? ' • A4 layout' : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <SecondaryButton
                  size="sm"
                  variant="outline"
                  leftIcon={Download}
                  onClick={() => handleDownloadPreview('word')}
                >
                  Download Preview
                </SecondaryButton>
                <SecondaryButton
                  size="sm"
                  variant="outline"
                  leftIcon={RefreshCw}
                  onClick={() => wordInputRef.current?.click()}
                >
                  Replace Document
                </SecondaryButton>
                <SecondaryButton
                  size="sm"
                  variant="danger"
                  leftIcon={Trash2}
                  onClick={() => setConfirmRemoveWord(true)}
                >
                  Remove Document
                </SecondaryButton>
              </div>
            </div>

            {wordDocument.warnings?.length > 0 && (
              <AlertBanner variant="info" title="A4 Page Check Advisory">
                {wordDocument.warnings.join(' ')}
              </AlertBanner>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 text-center">
            <UploadCloud className="h-8 w-8 text-tce-primary" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-tce-text">
              Upload one A4-page Word document (<code>.docx</code>)
            </p>
            <p className="mt-1 text-xs text-slate-500">Maximum size 10 MB • Only .docx accepted</p>
            <div className="mt-4">
              <PrimaryButton
                size="sm"
                leftIcon={UploadCloud}
                onClick={() => wordInputRef.current?.click()}
              >
                Select .docx File
              </PrimaryButton>
            </div>
          </div>
        )}
      </Card>

      {/* B. Supporting Data Dropdown (Strictly preserves "None") */}
      <Card
        title="B. Supporting Data Classification"
        subtitle="Original supporting data classification dropdown."
      >
        <div className="max-w-sm">
          <SelectDropdown
            label="Supporting Data"
            placeholder=""
            options={[{ value: 'None', label: 'None' }]}
            value={supportingDataOption}
            onChange={(e) => handleSupportingOptionChange(e.target.value)}
          />
        </div>
      </Card>

      {/* C. Statistical Data */}
      <Card
        title="C. Statistical Data & Editable Source Table"
        subtitle="Enter verified 2026 statistical figures for your unit and optionally attach an editable Word/Excel source file."
      >
        <form onSubmit={statForm.handleSubmit(handleAddStatRow)} noValidate className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-600">Suggested indicators:</span>
            {SUGGESTED_INDICATORS.map((ind) => (
              <button
                key={ind}
                type="button"
                onClick={() => statForm.setValue('indicator', ind, { shouldValidate: true })}
                className="rounded-full border border-slate-200 bg-tce-background px-2.5 py-1 text-xs font-medium text-tce-primary hover:border-tce-secondary hover:text-tce-secondary"
              >
                {ind}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormInput
              label="Table Title"
              required
              placeholder="e.g., Departmental Academic Metrics 2026"
              error={statForm.formState.errors.tableTitle?.message}
              {...statForm.register('tableTitle')}
            />
            <FormInput
              label="Reporting Period"
              required
              placeholder="e.g., Jan 2026 – Dec 2026"
              error={statForm.formState.errors.reportingPeriod?.message}
              {...statForm.register('reportingPeriod')}
            />
            <FormInput
              label="Indicator"
              required
              placeholder="e.g., Workshops / Guest Lectures"
              error={statForm.formState.errors.indicator?.message}
              {...statForm.register('indicator')}
            />
            <FormInput
              label="Value"
              required
              placeholder="Enter actual 2026 value"
              error={statForm.formState.errors.value?.message}
              {...statForm.register('value')}
            />
            <FormInput
              label="Unit"
              required
              placeholder="e.g., Count / Lakhs INR"
              error={statForm.formState.errors.unit?.message}
              {...statForm.register('unit')}
            />
            <FormInput
              label="Verified Source"
              required
              placeholder="e.g., Department IQAC Register"
              error={statForm.formState.errors.verifiedSource?.message}
              {...statForm.register('verifiedSource')}
            />
          </div>

          <PrimaryButton
            type="submit"
            size="sm"
            leftIcon={Plus}
            isLoading={statForm.formState.isSubmitting}
          >
            Add Statistical Entry
          </PrimaryButton>
        </form>

        <div className="mt-5">
          <DataTable
            columns={statColumns}
            data={statisticalTables}
            emptyTitle="No statistical entries added"
            emptyDescription="Use the form above to record verified 2026 departmental indicators."
          />
        </div>

        {/* Editable Word or Excel statistical file upload */}
        <div className="mt-6 border-t border-slate-200 pt-5">
          <input
            ref={statsFileInputRef}
            type="file"
            accept=".docx,.xlsx,.xls"
            aria-label="Upload Statistical Source File"
            className="sr-only"
            onChange={(e) => {
              handleStatsFileUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-tce-primary">
                Editable Statistical Source File (.docx, .xlsx, .xls)
              </h4>
              <p className="text-xs text-slate-500">Optional source spreadsheet or Word table</p>
            </div>
            <SecondaryButton
              size="sm"
              variant="outline"
              leftIcon={FileSpreadsheet}
              isLoading={statsFileUploading}
              onClick={() => statsFileInputRef.current?.click()}
            >
              {statisticalFile ? 'Replace Statistical File' : 'Upload Statistical File'}
            </SecondaryButton>
          </div>

          {statsFileError && (
            <div className="mt-3">
              <AlertBanner variant="error" title="Statistical File Error">
                {statsFileError}
              </AlertBanner>
            </div>
          )}

          {statsFileUploading && (
            <div className="mt-3">
              <ProgressIndicator value={statsFileProgress} label="Uploading statistical file" />
            </div>
          )}

          {statisticalFile && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-tce-background/60 p-3 text-xs">
              <span>
                <strong>{statisticalFile.originalFileName}</strong> ({formatKB(statisticalFile.fileSize)})
              </span>
              <div className="flex items-center gap-2">
                <SecondaryButton
                  size="sm"
                  variant="outline"
                  leftIcon={Download}
                  onClick={() => handleDownloadPreview('statistical')}
                >
                  Download
                </SecondaryButton>
                <SecondaryButton
                  size="sm"
                  variant="danger"
                  leftIcon={Trash2}
                  onClick={handleRemoveStatsFile}
                >
                  Remove
                </SecondaryButton>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* D. Chart Data */}
      <Card
        title="D. Chart Data & Editable Excel Sources"
        subtitle="Attach editable Excel (.xlsx / .xls) chart datasets with required metadata and one-line takeaway."
      >
        <form onSubmit={chartForm.handleSubmit(handleAddChart)} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SelectDropdown
              label="Chart Type"
              required
              placeholder=""
              options={CHART_TYPE_OPTIONS}
              error={chartForm.formState.errors.chartType?.message}
              {...chartForm.register('chartType')}
            />
            <FormInput
              label="Chart Title"
              required
              placeholder="e.g., Year-wise Research Publications"
              error={chartForm.formState.errors.chartTitle?.message}
              {...chartForm.register('chartTitle')}
            />
            <FormInput
              label="Reporting Period"
              required
              placeholder="e.g., 2024–2026"
              error={chartForm.formState.errors.reportingPeriod?.message}
              {...chartForm.register('reportingPeriod')}
            />
            <FormInput
              label="Units"
              required
              placeholder="e.g., Number of Papers"
              error={chartForm.formState.errors.units?.message}
              {...chartForm.register('units')}
            />
            <FormInput
              label="Legend (where applicable)"
              placeholder="e.g., SCI Indexed, Scopus"
              error={chartForm.formState.errors.legend?.message}
              {...chartForm.register('legend')}
            />
            <FormInput
              label="Verified Source"
              required
              placeholder="e.g., R&D Cell Database"
              error={chartForm.formState.errors.verifiedSource?.message}
              {...chartForm.register('verifiedSource')}
            />
          </div>

          <FormInput
            label="One-line Takeaway"
            required
            placeholder="e.g., Peer-reviewed publications increased 22% compared to the prior cycle."
            error={chartForm.formState.errors.oneLineTakeaway?.message}
            {...chartForm.register('oneLineTakeaway')}
          />

          <div className="rounded-lg border border-slate-200 bg-tce-background/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-tce-primary">
                  Editable Excel Source Data (.xlsx / .xls) *
                </p>
                <p className="text-xs text-slate-600">
                  {chartFile ? `${chartFile.name} (${formatKB(chartFile.size)})` : 'No Excel file selected'}
                </p>
              </div>
              <input
                ref={chartFileInputRef}
                type="file"
                accept=".xlsx,.xls"
                aria-label="Upload Chart Excel File"
                className="sr-only"
                onChange={(e) => handleChartFileSelect(e.target.files?.[0])}
              />
              <SecondaryButton
                size="sm"
                variant="outline"
                leftIcon={FileSpreadsheet}
                onClick={() => chartFileInputRef.current?.click()}
              >
                Select Excel File
              </SecondaryButton>
            </div>
            {chartFileError && (
              <p role="alert" className="mt-2 text-xs text-rose-600">
                {chartFileError}
              </p>
            )}
            {chartForm.formState.isSubmitting && chartProgress > 0 && (
              <div className="mt-3">
                <ProgressIndicator value={chartProgress} label="Uploading Excel data" />
              </div>
            )}
          </div>

          <PrimaryButton
            type="submit"
            size="sm"
            leftIcon={BarChart3}
            isLoading={chartForm.formState.isSubmitting}
          >
            Add Chart Entry
          </PrimaryButton>
        </form>

        {chartEntries.length > 0 && (
          <div className="mt-5 space-y-3">
            {chartEntries.map((chart, idx) => (
              <div
                key={chart._id || idx}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-sm"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge variant="info">{chart.chartType}</StatusBadge>
                    <span className="text-sm font-semibold text-tce-primary">
                      {chart.chartTitle}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    Period: {chart.reportingPeriod} • Units: {chart.units}
                    {chart.legend ? ` • Legend: ${chart.legend}` : ''} • Source:{' '}
                    {chart.verifiedSource}
                  </p>
                  <p className="text-tce-text">
                    <strong>Takeaway:</strong> {chart.oneLineTakeaway}
                  </p>
                  {chart.excelFile && (
                    <p className="text-slate-500">
                      Excel Source: <strong>{chart.excelFile.originalFileName}</strong> (
                      {formatKB(chart.excelFile.fileSize)})
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <SecondaryButton
                    size="sm"
                    variant="outline"
                    leftIcon={Download}
                    onClick={() => handleDownloadPreview('chart', chart._id)}
                  >
                    Download Excel
                  </SecondaryButton>
                  <SecondaryButton
                    size="sm"
                    variant="danger"
                    leftIcon={Trash2}
                    onClick={() => handleRemoveChart(chart._id)}
                  >
                    Remove
                  </SecondaryButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmationDialog
        isOpen={confirmRemoveWord}
        onClose={() => setConfirmRemoveWord(false)}
        onConfirm={handleRemoveWord}
        variant="danger"
        title="Remove Word Document?"
        message="Are you sure you want to remove the uploaded .docx Word document from this submission?"
        confirmLabel="Remove Document"
      />
    </div>
  );
}
