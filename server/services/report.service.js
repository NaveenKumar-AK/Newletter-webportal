import { Submission } from '../models/Submission.js';
import { User } from '../models/User.js';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import { ROLES, SUBMISSION_STATUSES } from '../constants/submissionStatus.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildReportMatch({
  reportingYear,
  department,
  designatedCategory,
  submissionStatus,
  submittedDate,
} = {}) {
  const andConditions = [];

  if (reportingYear && reportingYear !== 'ALL') {
    andConditions.push({ reportingYear: Number(reportingYear) });
  }

  if (designatedCategory && designatedCategory !== 'ALL') {
    andConditions.push({ designatedCategory });
  }

  if (department && department !== 'ALL' && String(department).trim()) {
    const regex = new RegExp(escapeRegex(String(department).trim()), 'i');
    andConditions.push({
      $or: [{ departmentUnit: regex }, { designatedCategory: regex }],
    });
  }

  if (submissionStatus && submissionStatus !== 'ALL') {
    const normalized = String(submissionStatus).trim().toUpperCase();
    if (normalized === 'PENDING') {
      andConditions.push({
        submissionStatus: {
          $in: [SUBMISSION_STATUSES.SUBMITTED, SUBMISSION_STATUSES.UNDER_REVIEW],
        },
      });
    } else {
      andConditions.push({ submissionStatus: normalized });
    }
  }

  if (submittedDate) {
    const parsed = new Date(`${submittedDate}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime())) {
      const dayEnd = new Date(parsed.getTime() + 24 * 60 * 60 * 1000 - 1);
      andConditions.push({
        $or: [
          { submittedAt: { $gte: parsed, $lte: dayEnd } },
          { submittedAt: null, createdAt: { $gte: parsed, $lte: dayEnd } },
        ],
      });
    }
  }

  return andConditions.length > 0 ? { $and: andConditions } : {};
}

/**
 * Computes aggregate submission statistics across status and content counts.
 */
export async function getSummaryReport(filters = { reportingYear: 2026 }) {
  const match = buildReportMatch({
    reportingYear: filters?.reportingYear ?? 2026,
    department: filters?.department,
    designatedCategory: filters?.designatedCategory,
    submissionStatus: filters?.submissionStatus,
    submittedDate: filters?.submittedDate,
  });

  const [statusCounts, contentTotals] = await Promise.all([
    Submission.aggregate([
      ...(Object.keys(match).length ? [{ $match: match }] : []),
      { $group: { _id: '$submissionStatus', count: { $sum: 1 } } },
    ]),
    Submission.aggregate([
      ...(Object.keys(match).length ? [{ $match: match }] : []),
      {
        $group: {
          _id: null,
          totalSubmissions: { $sum: 1 },
          totalEvents: { $sum: { $size: '$events' } },
          totalAchievements: { $sum: { $size: '$achievements' } },
          totalPhotographs: { $sum: { $size: '$photographs' } },
        },
      },
    ]),
  ]);

  const byStatus = {};
  for (const item of statusCounts) {
    byStatus[item._id] = item.count;
  }

  const totals = contentTotals[0] || {
    totalSubmissions: 0,
    totalEvents: 0,
    totalAchievements: 0,
    totalPhotographs: 0,
  };

  const approvedSubmissions = byStatus[SUBMISSION_STATUSES.APPROVED] || 0;
  const pendingSubmissions =
    (byStatus[SUBMISSION_STATUSES.SUBMITTED] || 0) +
    (byStatus[SUBMISSION_STATUSES.UNDER_REVIEW] || 0);
  const rejectedSubmissions = byStatus[SUBMISSION_STATUSES.REJECTED] || 0;
  const changesRequestedSubmissions = byStatus[SUBMISSION_STATUSES.CHANGES_REQUESTED] || 0;
  const draftSubmissions = byStatus[SUBMISSION_STATUSES.DRAFT] || 0;
  const completionPercentage =
    totals.totalSubmissions > 0
      ? Number(((approvedSubmissions / totals.totalSubmissions) * 100).toFixed(1))
      : 0;

  return {
    reportingYear: filters?.reportingYear && filters.reportingYear !== 'ALL' ? Number(filters.reportingYear) : 2026,
    totalSubmissions: totals.totalSubmissions,
    approvedSubmissions,
    pendingSubmissions,
    rejectedSubmissions,
    changesRequestedSubmissions,
    draftSubmissions,
    completionPercentage,
    totalEvents: totals.totalEvents,
    totalAchievements: totals.totalAchievements,
    totalPhotographs: totals.totalPhotographs,
    byStatus,
  };
}

/**
 * Computes submission counts grouped by the 18 official TCE designated person categories.
 */
export async function getCategoryBreakdownReport(filters = { reportingYear: 2026 }) {
  const match = buildReportMatch({
    reportingYear: filters?.reportingYear ?? 2026,
    department: filters?.department,
    designatedCategory: filters?.designatedCategory,
    submissionStatus: filters?.submissionStatus,
    submittedDate: filters?.submittedDate,
  });

  const rows = await Submission.aggregate([
    ...(Object.keys(match).length ? [{ $match: match }] : []),
    {
      $group: {
        _id: '$designatedCategory',
        total: { $sum: 1 },
        approved: {
          $sum: { $cond: [{ $eq: ['$submissionStatus', SUBMISSION_STATUSES.APPROVED] }, 1, 0] },
        },
        submitted: {
          $sum: { $cond: [{ $eq: ['$submissionStatus', SUBMISSION_STATUSES.SUBMITTED] }, 1, 0] },
        },
        underReview: {
          $sum: { $cond: [{ $eq: ['$submissionStatus', SUBMISSION_STATUSES.UNDER_REVIEW] }, 1, 0] },
        },
        changesRequested: {
          $sum: {
            $cond: [{ $eq: ['$submissionStatus', SUBMISSION_STATUSES.CHANGES_REQUESTED] }, 1, 0],
          },
        },
        rejected: {
          $sum: { $cond: [{ $eq: ['$submissionStatus', SUBMISSION_STATUSES.REJECTED] }, 1, 0] },
        },
      },
    },
  ]);

  const rowMap = new Map(rows.map((row) => [row._id, row]));

  return DESIGNATED_PERSONS.map((category) => {
    const stats = rowMap.get(category);
    const total = stats?.total || 0;
    const approved = stats?.approved || 0;
    return {
      designatedCategory: category,
      total,
      approved,
      submitted: stats?.submitted || 0,
      pending: (stats?.submitted || 0) + (stats?.underReview || 0),
      changesRequested: stats?.changesRequested || 0,
      rejected: stats?.rejected || 0,
      completionPercentage: total > 0 ? Number(((approved / total) * 100).toFixed(1)) : 0,
    };
  });
}

/**
 * Computes comprehensive analytics, department-wise statistics, trends, and status distribution.
 */
export async function getAnalyticsReport(filters = {}) {
  const match = buildReportMatch({
    reportingYear: filters?.reportingYear ?? 2026,
    department: filters?.department,
    designatedCategory: filters?.designatedCategory,
    submissionStatus: filters?.submissionStatus,
    submittedDate: filters?.submittedDate,
  });

  const [summary, totalRegisteredDepartments, matchingSubmissions] = await Promise.all([
    getSummaryReport(filters),
    User.countDocuments({ role: ROLES.USER }),
    Submission.find(match)
      .populate('userId', 'departmentUnitName designatedCategory inChargeName officialEmail')
      .sort({ submittedAt: -1, createdAt: -1 }),
  ]);

  // Department-wise grouping built strictly from live MongoDB records
  const deptMap = new Map();
  const trendMap = new Map();

  for (const sub of matchingSubmissions) {
    const deptKey = `${sub.departmentUnit}__${sub.designatedCategory}`;
    if (!deptMap.has(deptKey)) {
      deptMap.set(deptKey, {
        departmentUnit: sub.departmentUnit,
        designatedCategory: sub.designatedCategory,
        inChargeName: sub.inChargeName || sub.userId?.inChargeName || '—',
        total: 0,
        approved: 0,
        pending: 0,
        rejected: 0,
        changesRequested: 0,
        draft: 0,
        eventsCount: 0,
        achievementsCount: 0,
        photographsCount: 0,
        lastSubmittedAt: null,
      });
    }
    const d = deptMap.get(deptKey);
    d.total += 1;
    d.eventsCount += sub.events?.length || 0;
    d.achievementsCount += sub.achievements?.length || 0;
    d.photographsCount += sub.photographs?.length || 0;

    if (sub.submissionStatus === SUBMISSION_STATUSES.APPROVED) d.approved += 1;
    else if (
      sub.submissionStatus === SUBMISSION_STATUSES.SUBMITTED ||
      sub.submissionStatus === SUBMISSION_STATUSES.UNDER_REVIEW
    ) {
      d.pending += 1;
    } else if (sub.submissionStatus === SUBMISSION_STATUSES.REJECTED) d.rejected += 1;
    else if (sub.submissionStatus === SUBMISSION_STATUSES.CHANGES_REQUESTED) d.changesRequested += 1;
    else d.draft += 1;

    if (sub.submittedAt && (!d.lastSubmittedAt || sub.submittedAt > d.lastSubmittedAt)) {
      d.lastSubmittedAt = sub.submittedAt;
    }

    const refDate = sub.submittedAt || sub.createdAt;
    if (refDate) {
      const isoMonth = new Date(refDate).toISOString().slice(0, 7); // YYYY-MM
      if (!trendMap.has(isoMonth)) {
        trendMap.set(isoMonth, {
          period: isoMonth,
          label: new Date(`${isoMonth}-01T00:00:00.000Z`).toLocaleDateString('en-IN', {
            month: 'short',
            year: 'numeric',
            timeZone: 'UTC',
          }),
          totalCount: 0,
          approvedCount: 0,
        });
      }
      const tr = trendMap.get(isoMonth);
      tr.totalCount += 1;
      if (sub.submissionStatus === SUBMISSION_STATUSES.APPROVED) {
        tr.approvedCount += 1;
      }
    }
  }

  const departmentStats = Array.from(deptMap.values())
    .map((d) => ({
      ...d,
      completionPercentage: d.total > 0 ? Number(((d.approved / d.total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.total - a.total || a.departmentUnit.localeCompare(b.departmentUnit));

  const submissionTrends = Array.from(trendMap.values()).sort((a, b) =>
    a.period.localeCompare(b.period),
  );

  const total = summary.totalSubmissions;
  const pct = (count) => (total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0);

  const statusDistribution = [
    {
      status: SUBMISSION_STATUSES.APPROVED,
      label: 'Approved',
      count: summary.approvedSubmissions,
      percentage: pct(summary.approvedSubmissions),
      color: '#0F766E',
    },
    {
      status: 'PENDING',
      label: 'Pending Review',
      count: summary.pendingSubmissions,
      percentage: pct(summary.pendingSubmissions),
      color: '#D6A84F',
    },
    {
      status: SUBMISSION_STATUSES.CHANGES_REQUESTED,
      label: 'Changes Requested',
      count: summary.changesRequestedSubmissions,
      percentage: pct(summary.changesRequestedSubmissions),
      color: '#F59E0B',
    },
    {
      status: SUBMISSION_STATUSES.REJECTED,
      label: 'Rejected',
      count: summary.rejectedSubmissions,
      percentage: pct(summary.rejectedSubmissions),
      color: '#E11D48',
    },
    {
      status: SUBMISSION_STATUSES.DRAFT,
      label: 'Draft',
      count: summary.draftSubmissions,
      percentage: pct(summary.draftSubmissions),
      color: '#64748B',
    },
  ];

  const submissionRecords = matchingSubmissions.map((s) => ({
    _id: String(s._id),
    departmentUnit: s.departmentUnit,
    designatedCategory: s.designatedCategory,
    inChargeName: s.inChargeName || s.userId?.inChargeName || '—',
    reportingYear: s.reportingYear,
    submissionStatus: s.submissionStatus,
    submittedAt: s.submittedAt,
    updatedAt: s.updatedAt,
    eventsCount: s.events?.length || 0,
    achievementsCount: s.achievements?.length || 0,
    photographsCount: s.photographs?.length || 0,
    statisticalTablesCount: s.statisticalTables?.length || 0,
  }));

  return {
    summary: {
      ...summary,
      totalRegisteredDepartments,
    },
    departmentStats,
    submissionTrends,
    statusDistribution,
    submissionRecords,
  };
}

/**
 * Generates the consolidated Newsletter Content Summary ONLY from APPROVED submissions,
 * explicitly marking missing or unverified statistical metadata without fabrication.
 */
export async function getConsolidatedNewsletterSummary(filters = {}) {
  const match = buildReportMatch({
    reportingYear: filters?.reportingYear ?? 2026,
    department: filters?.department,
    designatedCategory: filters?.designatedCategory,
    submittedDate: filters?.submittedDate,
    submissionStatus: SUBMISSION_STATUSES.APPROVED,
  });

  const approvedSubmissions = await Submission.find(match)
    .populate('userId', 'departmentUnitName designatedCategory inChargeName officialEmail')
    .sort({ departmentUnit: 1, submittedAt: -1 });

  const items = approvedSubmissions.map((sub) => {
    const statisticalIndicators = (sub.statisticalTables || []).map((row) => {
      const value = row.value?.trim() || null;
      const reportingPeriod = row.reportingPeriod?.trim() || null;
      const unit = row.unit?.trim() || null;
      const verifiedSource = row.verifiedSource?.trim() || null;

      return {
        tableTitle: row.tableTitle || 'Untitled Indicator',
        indicator: row.indicator || 'Missing indicator',
        value: value ?? 'Missing',
        reportingPeriod: reportingPeriod ?? 'Missing',
        unit: unit ?? 'Missing',
        verifiedSource: verifiedSource ?? 'Unverified',
        hasMissingFields: !value || !reportingPeriod || !unit || !verifiedSource,
      };
    });

    const chartIndicators = (sub.chartEntries || []).map((c) => ({
      chartTitle: c.chartTitle,
      chartType: c.chartType,
      reportingPeriod: c.reportingPeriod?.trim() || 'Missing',
      units: c.units?.trim() || 'Missing',
      verifiedSource: c.verifiedSource?.trim() || 'Unverified',
      oneLineTakeaway: c.oneLineTakeaway || '',
      hasExcelSource: Boolean(c.excelFile?.originalFileName),
    }));

    return {
      submissionId: String(sub._id),
      departmentUnit: sub.departmentUnit,
      designatedCategory: sub.designatedCategory,
      inChargeName: sub.inChargeName || sub.userId?.inChargeName || '—',
      designation: sub.designation || '—',
      reportingYear: sub.reportingYear,
      submittedAt: sub.submittedAt,
      reviewedAt: sub.reviewedAt,
      yearAtAGlance: sub.yearAtAGlance?.trim() || 'Not provided',
      events: (sub.events || []).map((ev) => ({
        date: ev.date,
        title: ev.title,
        venue: ev.venue,
        organisingInstitution: ev.organisingInstitution,
        keyPersons: ev.keyPersons,
        designations: ev.designations,
        participantsBeneficiaries: ev.participantsBeneficiaries,
        outcome: ev.outcome,
      })),
      achievements: (sub.achievements || []).map((ach) => ({
        achievementTitle: ach.achievementTitle,
        date: ach.date,
        recipientName: ach.recipientName,
        designation: ach.designation,
        awardingInstitution: ach.awardingInstitution,
        rankPrize: ach.rankPrize,
        place: ach.place,
        description: ach.description,
      })),
      photographs: (sub.photographs || []).map((ph) => ({
        date: ph.date,
        title: ph.title,
        venue: ph.venue,
        namesAndDesignations: ph.namesAndDesignations,
        significance: ph.significance,
        caption: ph.caption,
        qualityStatus: ph.qualityReport?.status || 'PASS',
        width: ph.width,
        height: ph.height,
        originalFileUrl: ph.originalFileUrl,
      })),
      statisticalIndicators,
      chartIndicators,
      statisticalFile: sub.statisticalFile?.originalFileName
        ? {
            originalFileName: sub.statisticalFile.originalFileName,
            reportingPeriod: sub.statisticalFile.reportingPeriod || 'Missing',
            units: sub.statisticalFile.units || 'Missing',
            verifiedSource: sub.statisticalFile.verifiedSource || 'Unverified',
          }
        : null,
    };
  });

  return {
    reportingYear: filters?.reportingYear && filters.reportingYear !== 'ALL' ? Number(filters.reportingYear) : 2026,
    approvedCount: items.length,
    items,
  };
}
