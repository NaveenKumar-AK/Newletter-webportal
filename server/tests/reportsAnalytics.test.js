import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import JSZip from 'jszip';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Submission } from '../models/Submission.js';
import { ACCOUNT_STATUSES, ROLES, SUBMISSION_STATUSES } from '../constants/submissionStatus.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_reports';

function makeWords(count) {
  return Array.from({ length: count }, (_, i) => `metric${i + 1}`).join(' ');
}

function binaryParser(res, callback) {
  res.setEncoding('binary');
  res.data = '';
  res.on('data', (chunk) => {
    res.data += chunk;
  });
  res.on('end', () => {
    callback(null, Buffer.from(res.data, 'binary'));
  });
}

describe('Module 14: Reports, Visual Analytics, Approved Summary & Multi-Format Exports', () => {
  const app = createApp({ rateLimiter: null });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'module-14-reports-analytics-secret-32-chars';
    await connectDatabase(TEST_MONGO_URI);
    await User.syncIndexes();
    await Submission.syncIndexes();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await Submission.deleteMany({});
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });

  async function seedPortalData() {
    const passwordHash = await bcrypt.hash('AdminPass#2026', 10);
    await User.create({
      departmentUnitName: 'Editorial Board',
      designatedCategory: 'Registrar',
      inChargeName: 'Chief Editor',
      designation: 'Registrar',
      officialEmail: 'editor14@tce.edu',
      passwordHash,
      role: ROLES.ADMIN,
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
    });

    const userPassHash = await bcrypt.hash('UserPass#2026', 10);
    const cseUser = await User.create({
      departmentUnitName: 'Department of CSE',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Kavitha',
      designation: 'Professor',
      officialEmail: 'cse14@tce.edu',
      passwordHash: userPassHash,
      role: ROLES.USER,
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
    });
    const eceUser = await User.create({
      departmentUnitName: 'Department of ECE',
      designatedCategory: 'Dean R & D',
      inChargeName: 'Dr. Anand',
      designation: 'Professor',
      officialEmail: 'ece14@tce.edu',
      passwordHash: userPassHash,
      role: ROLES.USER,
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
    });

    await Submission.create([
      {
        userId: cseUser._id,
        departmentUnit: 'Department of CSE',
        designatedCategory: 'Dean Academics',
        inChargeName: 'Dr. Kavitha',
        designation: 'Professor',
        reportingYear: 2026,
        yearAtAGlance: makeWords(56),
        submissionStatus: SUBMISSION_STATUSES.APPROVED,
        submittedAt: new Date('2026-05-10T10:00:00.000Z'),
        reviewedAt: new Date('2026-05-15T12:00:00.000Z'),
        events: [
          {
            date: new Date('2026-02-20'),
            title: 'AI Research Colloquium',
            venue: 'CSE Seminar Hall',
            organisingInstitution: 'Dept of CSE',
            keyPersons: 'Dr. Raman',
            designations: 'Scientist',
            participantsBeneficiaries: '180 students',
            outcome: '3 funded joint labs launched.',
          },
        ],
        statisticalTables: [
          {
            tableTitle: '2026 Research Output',
            reportingPeriod: 'Jan-Dec 2026',
            indicator: 'Publications / Patents',
            value: '42',
            unit: 'Papers',
            verifiedSource: 'IQAC Verified Database',
          },
        ],
      },
      {
        userId: cseUser._id,
        departmentUnit: 'Department of CSE',
        designatedCategory: 'Dean Academics',
        inChargeName: 'Dr. Kavitha',
        designation: 'Professor',
        reportingYear: 2026,
        yearAtAGlance: makeWords(52),
        submissionStatus: SUBMISSION_STATUSES.SUBMITTED,
        submittedAt: new Date('2026-06-02T10:00:00.000Z'),
      },
      {
        userId: eceUser._id,
        departmentUnit: 'Department of ECE',
        designatedCategory: 'Dean R & D',
        inChargeName: 'Dr. Anand',
        designation: 'Professor',
        reportingYear: 2026,
        yearAtAGlance: makeWords(54),
        submissionStatus: SUBMISSION_STATUSES.REJECTED,
        submittedAt: new Date('2026-06-05T10:00:00.000Z'),
        adminRemarks: 'Secret non-approved summary should not leak to approved newsletter summary.',
      },
      {
        userId: eceUser._id,
        departmentUnit: 'Department of ECE',
        designatedCategory: 'Dean R & D',
        inChargeName: 'Dr. Anand',
        designation: 'Professor',
        reportingYear: 2026,
        yearAtAGlance: makeWords(54),
        submissionStatus: SUBMISSION_STATUSES.CHANGES_REQUESTED,
        submittedAt: new Date('2026-06-08T10:00:00.000Z'),
      },
    ]);

    const userAgent = request.agent(app);
    await userAgent.post('/api/auth/login').send({
      officialEmail: 'cse14@tce.edu',
      password: 'UserPass#2026',
    });

    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/login').send({
      officialEmail: 'editor14@tce.edu',
      password: 'AdminPass#2026',
    });

    return { userAgent, adminAgent };
  }

  it('computes accurate department analytics, trends, and filters exclusively for ADMIN', async () => {
    const { userAgent, adminAgent } = await seedPortalData();

    // Non-admin blocked
    expect((await userAgent.get('/api/reports/analytics')).status).toBe(403);
    expect((await userAgent.get('/api/reports/export/csv')).status).toBe(403);

    const fullAnalytics = await adminAgent.get('/api/reports/analytics').query({ reportingYear: 2026 });
    expect(fullAnalytics.status).toBe(200);
    const { summary, departmentStats, submissionTrends, statusDistribution } = fullAnalytics.body.data;

    expect(summary.totalSubmissions).toBe(4);
    expect(summary.approvedSubmissions).toBe(1);
    expect(summary.pendingSubmissions).toBe(1);
    expect(summary.rejectedSubmissions).toBe(1);
    expect(summary.changesRequestedSubmissions).toBe(1);
    expect(summary.completionPercentage).toBe(25);
    expect(summary.totalRegisteredDepartments).toBe(2);

    const cseStats = departmentStats.find((d) => d.departmentUnit === 'Department of CSE');
    expect(cseStats).toMatchObject({
      total: 2,
      approved: 1,
      pending: 1,
      completionPercentage: 50,
    });

    expect(submissionTrends.map((t) => t.period)).toEqual(['2026-05', '2026-06']);
    expect(statusDistribution.find((s) => s.status === 'APPROVED').percentage).toBe(25);

    // Filter by department + date
    const filtered = await adminAgent.get('/api/reports/analytics').query({
      reportingYear: 2026,
      department: 'ECE',
      submittedDate: '2026-06-05',
    });
    expect(filtered.body.data.summary.totalSubmissions).toBe(1);
    expect(filtered.body.data.summary.rejectedSubmissions).toBe(1);
  });

  it('builds consolidated newsletter summary strictly from APPROVED submissions with verified statistical integrity', async () => {
    const { adminAgent } = await seedPortalData();

    const summaryRes = await adminAgent
      .get('/api/reports/newsletter-summary')
      .query({ reportingYear: 2026 });
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.approvedCount).toBe(1);
    expect(summaryRes.body.data.items).toHaveLength(1);

    const item = summaryRes.body.data.items[0];
    expect(item.departmentUnit).toBe('Department of CSE');
    expect(item.events[0].title).toBe('AI Research Colloquium');
    expect(item.statisticalIndicators[0]).toMatchObject({
      indicator: 'Publications / Patents',
      value: '42',
      unit: 'Papers',
      reportingPeriod: 'Jan-Dec 2026',
      verifiedSource: 'IQAC Verified Database',
      hasMissingFields: false,
    });
  });

  it('exports CSV, genuine multi-sheet Excel (.xlsx), and valid PDF matching filtered database records', async () => {
    const { adminAgent } = await seedPortalData();

    // 1. CSV Export (filtered to CSE)
    const csvRes = await adminAgent
      .get('/api/reports/export/csv')
      .query({ reportingYear: 2026, department: 'CSE' });
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Department of CSE');
    expect(csvRes.text).not.toContain('Department of ECE');

    // 2. Excel (.xlsx) Export
    const excelRes = await adminAgent
      .get('/api/reports/export/excel')
      .query({ reportingYear: 2026 })
      .buffer(true)
      .parse(binaryParser);
    expect(excelRes.status).toBe(200);
    expect(excelRes.headers['content-type']).toContain('spreadsheetml.sheet');

    const zip = await JSZip.loadAsync(excelRes.body);
    const sheet1Xml = await zip.file('xl/worksheets/sheet1.xml').async('text');
    const sheet2Xml = await zip.file('xl/worksheets/sheet2.xml').async('text');
    const sheet3Xml = await zip.file('xl/worksheets/sheet3.xml').async('text');
    expect(sheet1Xml).toContain('Total Submissions');
    expect(sheet2Xml).toContain('Department of CSE');
    expect(sheet2Xml).toContain('Department of ECE');
    expect(sheet3Xml).toContain('Publications / Patents: 42 Papers');
    expect(sheet3Xml).toContain('IQAC Verified Database');
    expect(sheet3Xml).not.toContain('Secret non-approved summary');

    // 3. PDF Export
    const pdfRes = await adminAgent
      .get('/api/reports/export/pdf')
      .query({ reportingYear: 2026 })
      .buffer(true)
      .parse(binaryParser);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    const pdfString = pdfRes.body.toString('utf8');
    expect(pdfString.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfString).toContain('THIAGARAJAR COLLEGE OF ENGINEERING');
    expect(pdfString).toContain('Department of CSE');
    expect(pdfString).toContain('AI Research Colloquium');
    expect(pdfString).toContain('%%EOF');
  });
});
