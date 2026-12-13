import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Submission, DOCX_MIME, EXCEL_MIMES } from '../models/Submission.js';
import { ACCOUNT_STATUSES, ROLES, SUBMISSION_STATUSES } from '../constants/submissionStatus.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_admin_dash';

function makeWords(count) {
  return Array.from({ length: count }, (_, i) => `term${i + 1}`).join(' ');
}

describe('Module 12: Admin Dashboard, Department Management, Submission Filters & File Access', () => {
  const app = createApp({ rateLimiter: null });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'module-12-admin-dashboard-secret-32-chars';
    await connectDatabase(TEST_MONGO_URI);
    await User.syncIndexes();
    await Submission.syncIndexes();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await Submission.deleteMany({});
    await mongoose.connection.db.collection('reviewlogs').deleteMany({});
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });

  async function registerUser({ email, unit, category, inChargeName, designation = 'Professor' }) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({
      departmentUnitName: unit,
      designatedCategory: category,
      inChargeName,
      designation,
      officialEmail: email,
      password: 'Password@123',
    });
    expect(res.status).toBe(201);
    return { agent, user: res.body.data.user };
  }

  async function createAdminAgent(email = 'admin12@tce.edu') {
    const password = 'AdminStrongPassword#2026';
    const passwordHash = await bcrypt.hash(password, 10);
    await User.create({
      departmentUnitName: 'Editorial Board',
      designatedCategory: 'Registrar',
      inChargeName: 'Chief Editor',
      designation: 'Registrar',
      officialEmail: email,
      passwordHash,
      role: ROLES.ADMIN,
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
    });
    const adminAgent = request.agent(app);
    const loginRes = await adminAgent.post('/api/auth/login').send({
      officialEmail: email,
      password,
    });
    expect(loginRes.status).toBe(200);
    return adminAgent;
  }

  it('enforces ADMIN authorization on /api/admin/* endpoints and returns accurate live MongoDB stats', async () => {
    const { agent: userA, user: userObjA } = await registerUser({
      email: 'cse12@tce.edu',
      unit: 'Department of CSE',
      category: 'Dean Academics',
      inChargeName: 'Dr. Kavitha',
    });
    const { user: userObjB } = await registerUser({
      email: 'it12@tce.edu',
      unit: 'Department of IT',
      category: 'Dean R & D',
      inChargeName: 'Dr. Ramesh',
    });
    const adminAgent = await createAdminAgent();

    // Non-admin access blocked
    expect((await request(app).get('/api/admin/stats')).status).toBe(401);
    expect((await userA.get('/api/admin/stats')).status).toBe(403);
    expect((await userA.get('/api/admin/users')).status).toBe(403);
    expect((await userA.get('/api/admin/submissions')).status).toBe(403);

    // Seed diverse submissions across statuses
    await Submission.create([
      {
        userId: userObjA._id,
        departmentUnit: 'Department of CSE',
        designatedCategory: 'Dean Academics',
        inChargeName: 'Dr. Kavitha',
        designation: 'Professor',
        reportingYear: 2026,
        yearAtAGlance: makeWords(55),
        submissionStatus: SUBMISSION_STATUSES.SUBMITTED,
        submittedAt: new Date('2026-06-10T10:00:00.000Z'),
      },
      {
        userId: userObjA._id,
        departmentUnit: 'Department of CSE',
        designatedCategory: 'Dean Academics',
        inChargeName: 'Dr. Kavitha',
        designation: 'Professor',
        reportingYear: 2026,
        yearAtAGlance: makeWords(55),
        submissionStatus: SUBMISSION_STATUSES.UNDER_REVIEW,
        submittedAt: new Date('2026-06-11T10:00:00.000Z'),
      },
      {
        userId: userObjB._id,
        departmentUnit: 'Department of IT',
        designatedCategory: 'Dean R & D',
        inChargeName: 'Dr. Ramesh',
        designation: 'Professor',
        reportingYear: 2026,
        yearAtAGlance: makeWords(55),
        submissionStatus: SUBMISSION_STATUSES.APPROVED,
        submittedAt: new Date('2026-06-12T10:00:00.000Z'),
      },
      {
        userId: userObjB._id,
        departmentUnit: 'Department of IT',
        designatedCategory: 'Dean R & D',
        inChargeName: 'Dr. Ramesh',
        designation: 'Professor',
        reportingYear: 2026,
        yearAtAGlance: makeWords(55),
        submissionStatus: SUBMISSION_STATUSES.REJECTED,
        submittedAt: new Date('2026-06-12T11:00:00.000Z'),
      },
      {
        userId: userObjB._id,
        departmentUnit: 'Department of IT',
        designatedCategory: 'Dean R & D',
        inChargeName: 'Dr. Ramesh',
        designation: 'Professor',
        reportingYear: 2026,
        yearAtAGlance: makeWords(20),
        submissionStatus: SUBMISSION_STATUSES.DRAFT,
      },
    ]);

    const statsRes = await adminAgent.get('/api/admin/stats');
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.stats).toMatchObject({
      totalUsers: 2,
      totalSubmissions: 5,
      pendingSubmissions: 2, // SUBMITTED + UNDER_REVIEW
      approvedSubmissions: 1,
      rejectedSubmissions: 1,
      changesRequestedSubmissions: 0,
      draftSubmissions: 1,
      pendingSectorVerification: 0,
      pendingAdminApprovals: 0,
    });
    expect(statsRes.body.data.stats.bySector).toHaveLength(18);
    expect(statsRes.body.data.stats.recentSubmissions).toHaveLength(5);
  });

  it('supports department search, filtering, pagination, submission counts, and status management', async () => {
    const { user: cseUser } = await registerUser({
      email: 'cse.dept@tce.edu',
      unit: 'Department of CSE',
      category: 'Dean Academics',
      inChargeName: 'Dr. Kavitha',
    });
    await registerUser({
      email: 'ece.dept@tce.edu',
      unit: 'Department of ECE',
      category: 'Dean R & D',
      inChargeName: 'Dr. Anand',
    });
    const adminAgent = await createAdminAgent();

    await Submission.create([
      {
        userId: cseUser._id,
        departmentUnit: 'Department of CSE',
        designatedCategory: 'Dean Academics',
        inChargeName: 'Dr. Kavitha',
        designation: 'Professor',
        reportingYear: 2026,
        yearAtAGlance: makeWords(55),
        submissionStatus: SUBMISSION_STATUSES.SUBMITTED,
      },
      {
        userId: cseUser._id,
        departmentUnit: 'Department of CSE',
        designatedCategory: 'Dean Academics',
        inChargeName: 'Dr. Kavitha',
        designation: 'Professor',
        reportingYear: 2026,
        yearAtAGlance: makeWords(55),
        submissionStatus: SUBMISSION_STATUSES.APPROVED,
      },
    ]);

    // Search + pagination
    const listRes = await adminAgent
      .get('/api/admin/users')
      .query({ role: 'USER', search: 'CSE', page: 1, limit: 5 });
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.users).toHaveLength(1);
    expect(listRes.body.data.users[0].submissionCount).toBe(2);
    expect(listRes.body.data.pagination.totalItems).toBe(1);

    // Suspend ECE / CSE user
    const suspendRes = await adminAgent
      .patch(`/api/admin/users/${cseUser._id}/status`)
      .send({ accountStatus: ACCOUNT_STATUSES.SUSPENDED });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.data.user.accountStatus).toBe(ACCOUNT_STATUSES.SUSPENDED);

    const suspendedFilterRes = await adminAgent
      .get('/api/admin/users')
      .query({ role: 'USER', accountStatus: ACCOUNT_STATUSES.SUSPENDED });
    expect(suspendedFilterRes.body.data.users).toHaveLength(1);
  });

  it('filters submissions by status, department, date, and Submission ID, and grants authorized file downloads to ADMIN', async () => {
    const { agent: ownerAgent, user: owner } = await registerUser({
      email: 'eee12@tce.edu',
      unit: 'Department of EEE',
      category: 'SDG Coordinator',
      inChargeName: 'Dr. Meenakshi',
    });
    const { agent: otherUserAgent } = await registerUser({
      email: 'civil12@tce.edu',
      unit: 'Department of Civil',
      category: 'Dean - Students',
      inChargeName: 'Dr. Balaji',
    });
    const adminAgent = await createAdminAgent();

    const targetSub = await Submission.create({
      userId: owner._id,
      departmentUnit: 'Department of EEE',
      designatedCategory: 'SDG Coordinator',
      inChargeName: 'Dr. Meenakshi',
      designation: 'Professor',
      reportingYear: 2026,
      yearAtAGlance: makeWords(56),
      submissionStatus: SUBMISSION_STATUSES.SUBMITTED,
      submittedAt: new Date('2026-06-15T09:30:00.000Z'),
      photographs: [
        {
          date: new Date('2026-03-10'),
          title: 'Smart Grid Keynote',
          venue: 'EEE Auditorium',
          namesAndDesignations: 'Dr. Meenakshi & Guest',
          significance: 'Annual Energy Summit',
          caption: makeWords(24),
          originalFileUrl: 'https://res.cloudinary.com/demo/image/upload/eee-photo1.jpg',
          publicId: 'tce/photos/eee-photo1',
          fileSize: 2100000,
          mimeType: 'image/jpeg',
          width: 2400,
          height: 1600,
          additionalOriginalFiles: [
            {
              originalFileUrl: 'https://res.cloudinary.com/demo/image/upload/eee-photo2.jpg',
              publicId: 'tce/photos/eee-photo2',
              fileSize: 2200000,
              mimeType: 'image/jpeg',
              width: 2400,
              height: 1600,
            },
          ],
        },
      ],
      wordDocument: {
        originalFileName: 'EEE_Annual_2026.docx',
        mimeType: DOCX_MIME,
        fileSize: 88000,
        fileUrl: 'https://res.cloudinary.com/demo/raw/upload/eee-annual-2026.docx',
        publicId: 'tce/docs/eee-annual-2026',
        pageCount: 1,
        isA4Size: true,
      },
      statisticalFile: {
        originalFileName: 'EEE_Metrics_2026.xlsx',
        mimeType: EXCEL_MIMES[0],
        fileSize: 42000,
        fileUrl: 'https://res.cloudinary.com/demo/raw/upload/eee-metrics.xlsx',
        publicId: 'tce/stats/eee-metrics',
      },
      chartEntries: [
        {
          chartTitle: 'Publication Growth',
          chartType: 'Bar Chart',
          reportingPeriod: '2025-2026',
          units: 'Papers',
          verifiedSource: 'R&D Cell',
          oneLineTakeaway: 'Publications rose by 28% in 2026.',
          excelFile: {
            originalFileName: 'Publication_Growth.xlsx',
            mimeType: EXCEL_MIMES[0],
            fileSize: 31000,
            fileUrl: 'https://res.cloudinary.com/demo/raw/upload/pub-growth.xlsx',
            publicId: 'tce/charts/pub-growth',
          },
        },
      ],
    });

    // Pending status filter
    const pendingRes = await adminAgent
      .get('/api/admin/submissions')
      .query({ submissionStatus: 'PENDING' });
    expect(pendingRes.status).toBe(200);
    expect(pendingRes.body.data.submissions).toHaveLength(1);

    // Search by Submission ID suffix & submittedDate filter
    const suffix = String(targetSub._id).slice(-6);
    const idSearchRes = await adminAgent
      .get('/api/admin/submissions')
      .query({ search: suffix, submittedDate: '2026-06-15' });
    expect(idSearchRes.status).toBe(200);
    expect(idSearchRes.body.data.submissions).toHaveLength(1);

    // Date mismatch returns 0
    const dateMissRes = await adminAgent
      .get('/api/admin/submissions')
      .query({ submittedDate: '2026-06-20' });
    expect(dateMissRes.body.data.submissions).toHaveLength(0);

    // Authorized ADMIN downloads (Word, Statistical Excel, Chart Excel, Primary & Secondary Photograph)
    const photoId = String(targetSub.photographs[0]._id);
    const chartId = String(targetSub.chartEntries[0]._id);

    const dlWord = await adminAgent.get(`/api/documents/${targetSub._id}/download/word`);
    expect(dlWord.status).toBe(200);
    expect(dlWord.body.data.download.originalFileName).toBe('EEE_Annual_2026.docx');

    const dlStats = await adminAgent.get(`/api/documents/${targetSub._id}/download/statistical`);
    expect(dlStats.status).toBe(200);
    expect(dlStats.body.data.download.originalFileName).toBe('EEE_Metrics_2026.xlsx');

    const dlChart = await adminAgent
      .get(`/api/documents/${targetSub._id}/download/chart`)
      .query({ itemId: chartId });
    expect(dlChart.status).toBe(200);
    expect(dlChart.body.data.download.originalFileName).toBe('Publication_Growth.xlsx');

    const dlPhoto0 = await adminAgent
      .get(`/api/documents/${targetSub._id}/download/photograph`)
      .query({ itemId: photoId, slot: '0' });
    expect(dlPhoto0.status).toBe(200);
    expect(dlPhoto0.body.data.download.fileUrl).toContain('eee-photo1.jpg');

    const dlPhoto1 = await adminAgent
      .get(`/api/documents/${targetSub._id}/download/photograph`)
      .query({ itemId: photoId, slot: '1' });
    expect(dlPhoto1.status).toBe(200);
    expect(dlPhoto1.body.data.download.fileUrl).toContain('eee-photo2.jpg');

    // Other regular user is blocked from downloading owner's files; owner & admin allowed
    const otherForbidden = await otherUserAgent
      .get(`/api/documents/${targetSub._id}/download/photograph`)
      .query({ itemId: photoId });
    expect(otherForbidden.status).toBe(403);
    expect((await ownerAgent.get(`/api/documents/${targetSub._id}/download/word`)).status).toBe(200);
  });
});
