import {
  getAnalyticsReport,
  getCategoryBreakdownReport,
  getConsolidatedNewsletterSummary,
  getSummaryReport,
} from '../services/report.service.js';
import {
  buildCsvReportBuffer,
  buildExcelWorkbookBuffer,
  buildPdfReportBuffer,
} from '../services/reportExport.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

function extractReportFilters(query = {}) {
  return {
    reportingYear: query.reportingYear || 2026,
    department: query.department,
    designatedCategory: query.designatedCategory,
    submissionStatus: query.submissionStatus,
    submittedDate: query.submittedDate,
  };
}

export const summary = asyncHandler(async (req, res) => {
  const report = await getSummaryReport(extractReportFilters(req.query));
  return sendSuccess(res, {
    message: 'Newsletter summary report generated',
    data: { report },
  });
});

export const byCategory = asyncHandler(async (req, res) => {
  const breakdown = await getCategoryBreakdownReport(extractReportFilters(req.query));
  return sendSuccess(res, {
    message: 'Designated category breakdown generated',
    data: { breakdown },
  });
});

export const analytics = asyncHandler(async (req, res) => {
  const report = await getAnalyticsReport(extractReportFilters(req.query));
  return sendSuccess(res, {
    message: 'Department analytics report generated',
    data: report,
  });
});

export const newsletterSummary = asyncHandler(async (req, res) => {
  const consolidated = await getConsolidatedNewsletterSummary(extractReportFilters(req.query));
  return sendSuccess(res, {
    message: 'Consolidated approved newsletter summary generated',
    data: consolidated,
  });
});

export const exportCsv = asyncHandler(async (req, res) => {
  const filters = extractReportFilters(req.query);
  const { departmentStats } = await getAnalyticsReport(filters);

  const headers = [
    'Department / Unit Name',
    'Designated Category',
    'In-charge Name',
    'Total Submissions',
    'Approved',
    'Pending Review',
    'Changes Requested',
    'Rejected',
    'Draft',
    'Completion (%)',
    'Events Count',
    'Achievements Count',
    'Photographs Count',
  ];

  const rows = departmentStats.map((row) => [
    row.departmentUnit,
    row.designatedCategory,
    row.inChargeName,
    row.total,
    row.approved,
    row.pending,
    row.changesRequested,
    row.rejected,
    row.draft,
    row.completionPercentage,
    row.eventsCount,
    row.achievementsCount,
    row.photographsCount,
  ]);

  const buffer = buildCsvReportBuffer(headers, rows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="tce-newsletter-2026-department-report.csv"',
  );
  return res.status(200).send(buffer);
});

export const exportExcel = asyncHandler(async (req, res) => {
  const filters = extractReportFilters(req.query);
  const [{ summary: kpis, departmentStats }, consolidated] = await Promise.all([
    getAnalyticsReport(filters),
    getConsolidatedNewsletterSummary(filters),
  ]);

  const buffer = await buildExcelWorkbookBuffer([
    {
      name: 'Analytics Summary',
      headers: ['Metric', 'Value'],
      rows: [
        ['Reporting Year', kpis.reportingYear],
        ['Registered Departments', kpis.totalRegisteredDepartments],
        ['Total Submissions', kpis.totalSubmissions],
        ['Approved Submissions', kpis.approvedSubmissions],
        ['Pending Submissions', kpis.pendingSubmissions],
        ['Changes Requested', kpis.changesRequestedSubmissions],
        ['Rejected Submissions', kpis.rejectedSubmissions],
        ['Draft Submissions', kpis.draftSubmissions],
        ['Completion Percentage (%)', kpis.completionPercentage],
        ['Total Events', kpis.totalEvents],
        ['Total Achievements', kpis.totalAchievements],
        ['Total Photographs', kpis.totalPhotographs],
      ],
    },
    {
      name: 'Department Report',
      headers: [
        'Department / Unit',
        'Category',
        'In-charge',
        'Total',
        'Approved',
        'Pending',
        'Changes Requested',
        'Rejected',
        'Completion (%)',
      ],
      rows: departmentStats.map((d) => [
        d.departmentUnit,
        d.designatedCategory,
        d.inChargeName,
        d.total,
        d.approved,
        d.pending,
        d.changesRequested,
        d.rejected,
        d.completionPercentage,
      ]),
    },
    {
      name: 'Approved Content',
      headers: [
        'Department / Unit',
        'Category',
        'Year Highlights - JAN 2026 - DEC 2026',
        'Events Count',
        'Achievements Count',
        'Photographs Count',
        'Statistical Indicators',
      ],
      rows: consolidated.items.map((item) => [
        item.departmentUnit,
        item.designatedCategory,
        item.yearAtAGlance,
        item.events.length,
        item.achievements.length,
        item.photographs.length,
        item.statisticalIndicators
          .map(
            (s) =>
              `${s.indicator}: ${s.value} ${s.unit} (${s.reportingPeriod}, Source: ${s.verifiedSource})`,
          )
          .join(' | ') || 'None reported',
      ]),
    },
  ]);

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="tce-newsletter-2026-analytics-report.xlsx"',
  );
  return res.status(200).send(buffer);
});

export const exportPdf = asyncHandler(async (req, res) => {
  const filters = extractReportFilters(req.query);
  const [{ summary: kpis, departmentStats }, consolidated] = await Promise.all([
    getAnalyticsReport(filters),
    getConsolidatedNewsletterSummary(filters),
  ]);

  const lines = [
    { heading: '1. Dashboard Analytics Summary' },
    `Reporting Period: ${kpis.reportingYear} | Registered Departments: ${kpis.totalRegisteredDepartments}`,
    `Total Submissions: ${kpis.totalSubmissions} | Approved: ${kpis.approvedSubmissions} | Pending: ${kpis.pendingSubmissions} | Changes Requested: ${kpis.changesRequestedSubmissions} | Rejected: ${kpis.rejectedSubmissions}`,
    `Submission Completion Percentage: ${kpis.completionPercentage}%`,
    { heading: '2. Department-Wise Statistics' },
    ...departmentStats.map(
      (d) =>
        `${d.departmentUnit} (${d.designatedCategory}): Total=${d.total}, Approved=${d.approved}, Pending=${d.pending}, Rejected=${d.rejected}, Completion=${d.completionPercentage}%`,
    ),
    { heading: '3. Approved Newsletter Content Summary' },
  ];

  if (consolidated.items.length === 0) {
    lines.push('No approved submissions match the active report filters.');
  } else {
    consolidated.items.forEach((item, idx) => {
      lines.push({ heading: `3.${idx + 1} ${item.departmentUnit} (${item.designatedCategory})` });
      lines.push(`Year Highlights - JAN 2026 - DEC 2026: ${item.yearAtAGlance}`);
      lines.push(
        `Events (${item.events.length}): ${
          item.events.map((e) => `${e.title} [${e.venue}]`).join('; ') || 'None reported'
        }`,
      );
      lines.push(
        `Achievements (${item.achievements.length}): ${
          item.achievements
            .map((a) => {
              const suffix = [a.recipientName, a.rankPrize].filter(Boolean).join(' - ');
              return suffix ? `${a.achievementTitle} (${suffix})` : a.achievementTitle;
            })
            .join('; ') || 'None reported'
        }`,
      );
      lines.push(`Photographs (${item.photographs.length}): ${item.photographs.map((p) => p.title).join('; ') || 'None reported'}`);
      if (item.statisticalIndicators.length > 0) {
        item.statisticalIndicators.forEach((s) => {
          lines.push(
            `Indicator [${s.indicator}]: ${s.value} ${s.unit} | Period: ${s.reportingPeriod} | Source: ${s.verifiedSource}`,
          );
        });
      } else {
        lines.push('Statistical Indicators: None reported');
      }
    });
  }

  const buffer = buildPdfReportBuffer({
    title: 'THIAGARAJAR COLLEGE OF ENGINEERING - ANNUAL NEWSLETTER 2026',
    subtitle: 'Official Administrative Analytics & Approved Content Summary Report',
    lines,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="tce-newsletter-2026-report.pdf"',
  );
  return res.status(200).send(buffer);
});
