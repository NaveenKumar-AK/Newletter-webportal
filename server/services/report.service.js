import { Submission } from '../models/Submission.js';
import { User } from '../models/User.js';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import { ROLES, SUBMISSION_STATUSES } from '../constants/submissionStatus.js';

const APPROVED_STATUSES = [SUBMISSION_STATUSES.APPROVED, SUBMISSION_STATUSES.PUBLISHED];
const PENDING_STATUSES = [
  SUBMISSION_STATUSES.SUBMITTED,
  SUBMISSION_STATUSES.UNDER_REVIEW,
  SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION,
  SUBMISSION_STATUSES.UNDER_SECTOR_REVIEW,
  SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL,
];
const REJECTED_STATUSES = [
  SUBMISSION_STATUSES.REJECTED,
  SUBMISSION_STATUSES.REJECTED_BY_SECTOR_ADMIN,
  SUBMISSION_STATUSES.REJECTED_BY_ADMIN,
];
const CHANGES_REQUESTED_STATUSES = [
  SUBMISSION_STATUSES.CHANGES_REQUESTED,
  SUBMISSION_STATUSES.CHANGES_REQUESTED_FROM_USER,
  SUBMISSION_STATUSES.CHANGES_REQUESTED_BY_ADMIN,
];

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countSubmissionPhotographs(sub) {
  const legacyCount = sub.photographs?.length || 0;
  const eventCount = (sub.events || []).reduce(
    (sum, ev) => sum + (ev.photographs?.length || 0),
    0,
  );
  const achievementCount = (sub.achievements || []).reduce(
    (sum, ach) => sum + (ach.photographs?.length || 0),
    0,
  );
  return legacyCount + eventCount + achievementCount;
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
      andConditions.push({ submissionStatus: { $in: PENDING_STATUSES } });
    } else if (normalized === SUBMISSION_STATUSES.APPROVED) {
      andConditions.push({ submissionStatus: { $in: APPROVED_STATUSES } });
    } else if (normalized === SUBMISSION_STATUSES.REJECTED) {
      andConditions.push({ submissionStatus: { $in: REJECTED_STATUSES } });
    } else if (normalized === SUBMISSION_STATUSES.CHANGES_REQUESTED) {
      andConditions.push({ submissionStatus: { $in: CHANGES_REQUESTED_STATUSES } });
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
        $project: {
          eventsCount: { $size: { $ifNull: ['$events', []] } },
          achievementsCount: { $size: { $ifNull: ['$achievements', []] } },
          legacyPhotoCount: { $size: { $ifNull: ['$photographs', []] } },
          eventPhotoCount: {
            $reduce: {
              input: { $ifNull: ['$events', []] },
              initialValue: 0,
              in: { $add: ['$$value', { $size: { $ifNull: ['$$this.photographs', []] } }] },
            },
          },
          achievementPhotoCount: {
            $reduce: {
              input: { $ifNull: ['$achievements', []] },
              initialValue: 0,
              in: { $add: ['$$value', { $size: { $ifNull: ['$$this.photographs', []] } }] },
            },
          },
        },
      },
      {
        $group: {
          _id: null,
          totalSubmissions: { $sum: 1 },
          totalEvents: { $sum: '$eventsCount' },
          totalAchievements: { $sum: '$achievementsCount' },
          totalPhotographs: {
            $sum: { $add: ['$legacyPhotoCount', '$eventPhotoCount', '$achievementPhotoCount'] },
          },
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

  const approvedSubmissions = APPROVED_STATUSES.reduce((sum, status) => sum + (byStatus[status] || 0), 0);
  const pendingSubmissions = PENDING_STATUSES.reduce((sum, status) => sum + (byStatus[status] || 0), 0);
  const rejectedSubmissions = REJECTED_STATUSES.reduce((sum, status) => sum + (byStatus[status] || 0), 0);
  const changesRequestedSubmissions = CHANGES_REQUESTED_STATUSES.reduce(
    (sum, status) => sum + (byStatus[status] || 0),
    0,
  );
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
          $sum: { $cond: [{ $in: ['$submissionStatus', APPROVED_STATUSES] }, 1, 0] },
        },
        submitted: {
          $sum: {
            $cond: [
              {
                $in: [
                  '$submissionStatus',
                  [
                    SUBMISSION_STATUSES.SUBMITTED,
                    SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION,
                    SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL,
                  ],
                ],
              },
              1,
              0,
            ],
          },
        },
        underReview: {
          $sum: {
            $cond: [
              {
                $in: [
                  '$submissionStatus',
                  [SUBMISSION_STATUSES.UNDER_REVIEW, SUBMISSION_STATUSES.UNDER_SECTOR_REVIEW],
                ],
              },
              1,
              0,
            ],
          },
        },
        changesRequested: {
          $sum: {
            $cond: [{ $in: ['$submissionStatus', CHANGES_REQUESTED_STATUSES] }, 1, 0],
          },
        },
        rejected: {
          $sum: { $cond: [{ $in: ['$submissionStatus', REJECTED_STATUSES] }, 1, 0] },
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
    d.photographsCount += countSubmissionPhotographs(sub);

    if (APPROVED_STATUSES.includes(sub.submissionStatus)) d.approved += 1;
    else if (PENDING_STATUSES.includes(sub.submissionStatus)) {
      d.pending += 1;
    } else if (REJECTED_STATUSES.includes(sub.submissionStatus)) d.rejected += 1;
    else if (CHANGES_REQUESTED_STATUSES.includes(sub.submissionStatus)) d.changesRequested += 1;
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
      if (APPROVED_STATUSES.includes(sub.submissionStatus)) {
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
    photographsCount: countSubmissionPhotographs(s),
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
        photographsCount: ev.photographs?.length || 0,
        documentsCount: ev.documents?.length || 0,
        chartsCount: ev.charts?.length || 0,
      })),
      achievements: (sub.achievements || []).map((ach) => ({
        achievementTitle: ach.achievementTitle,
        date: ach.date,
        reportingPeriod: ach.reportingPeriod,
        achievementCategory: ach.achievementCategory,
        recipientName: ach.recipientName,
        designation: ach.designation,
        awardingInstitution: ach.awardingInstitution,
        rankPrize: ach.rankPosition || ach.rankPrize || '',
        place: ach.place,
        description: ach.description,
        photographsCount: ach.photographs?.length || 0,
        documentsCount: ach.documents?.length || 0,
        chartsCount: ach.charts?.length || 0,
      })),
      photographs: [
        ...(sub.photographs || []).map((ph) => ({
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
        ...(sub.events || []).flatMap((ev) =>
          (ev.photographs || []).map((ph) => ({
            title: ph.title,
            qualityStatus: ph.qualityReport?.status || 'PASS',
            width: ph.width,
            height: ph.height,
            originalFileUrl: ph.originalFileUrl,
          })),
        ),
        ...(sub.achievements || []).flatMap((ach) =>
          (ach.photographs || []).map((ph) => ({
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
        ),
      ],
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
