import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Submission } from '../models/Submission.js';
import { ReviewLog } from '../models/ReviewLog.js';
import { ACCOUNT_STATUSES, ROLES, SUBMISSION_STATUSES } from '../constants/submissionStatus.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_api';

function makeWords(count) {
  return Array.from({ length: count }, (_, i) => `term${i + 1}`).join(' ');
}

describe('Module 02: API Foundation, Auth RBAC, IDOR Protection & Review Workflow', () => {
  const app = createApp({ rateLimiter: null });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'vitest-only-secret-key-at-least-32-characters-long';
    await connectDatabase(TEST_MONGO_URI);
    await User.syncIndexes();
    await Submission.syncIndexes();
    await ReviewLog.syncIndexes();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Submission.deleteMany({}),
      ReviewLog.collection.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });

  async function registerAndAgent(email, category = 'Dean Academics', unit = 'CSE') {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({
      departmentUnitName: unit,
      designatedCategory: category,
      inChargeName: 'Dr. Faculty Rep',
      designation: 'Associate Professor',
      officialEmail: email,
      password: 'StrongPassword#2026',
    });
    return { agent, res };
  }

  async function createAdminAndLogin(email = 'chief.admin@tce.edu') {
    const password = 'AdminStrongPassword#2026';
    const passwordHash = await bcrypt.hash(password, 10);
    await User.create({
      departmentUnitName: 'Editorial Office',
      designatedCategory: 'Registrar',
      inChargeName: 'Dr. Editorial Admin',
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

  async function createSectorAndLogin(category, email) {
    const password = 'SectorStrongPassword#2026';
    await User.create({
      departmentUnitName: category,
      designatedCategory: category,
      inChargeName: 'Sector Reviewer',
      designation: 'Sector Administrator',
      officialEmail: email,
      passwordHash: await bcrypt.hash(password, 10),
      role: ROLES.SECTOR_ADMIN,
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
    });
    const sectorAgent = request.agent(app);
    const loginRes = await sectorAgent.post('/api/auth/login').send({
      officialEmail: email,
      password,
      portalRole: ROLES.SECTOR_ADMIN,
    });
    expect(loginRes.status).toBe(200);
    return sectorAgent;
  }

  it('registers USER with HTTP-only cookie, rejects role escalation, and rejects duplicate emails', async () => {
    const escalatedRes = await request(app).post('/api/auth/register').send({
      departmentUnitName: 'Mech',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Test',
      designation: 'Professor',
      officialEmail: 'escalate@tce.edu',
      password: 'Password#2026',
      role: 'ADMIN',
    });
    expect(escalatedRes.status).toBe(400);

    const { agent, res } = await registerAndAgent('cse.unit@tce.edu');
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe(ROLES.USER);
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.headers['set-cookie'][0]).toContain('HttpOnly');

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.officialEmail).toBe('cse.unit@tce.edu');

    const dupRes = await request(app).post('/api/auth/register').send({
      departmentUnitName: 'CSE Duplicate',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Other Rep',
      designation: 'Lecturer',
      officialEmail: 'cse.unit@tce.edu',
      password: 'Password#2026',
    });
    expect(dupRes.status).toBe(409);
  });

  it('enforces IDOR protection across users and supports multiple submissions per unit', async () => {
    const { agent: userA } = await registerAndAgent('usera@tce.edu', 'Dean Academics', 'CSE');
    const { agent: userB } = await registerAndAgent('userb@tce.edu', 'Librarian', 'Central Library');

    const sub1 = await userA.post('/api/submissions').send({
      yearAtAGlance: makeWords(55),
    });
    const sub2 = await userA.post('/api/submissions').send({
      departmentUnit: 'CSE AI Cell',
      yearAtAGlance: makeWords(60),
    });
    expect(sub1.status).toBe(201);
    expect(sub2.status).toBe(201);

    const listA = await userA.get('/api/submissions');
    expect(listA.body.data.submissions).toHaveLength(2);

    // User B cannot view, edit, or delete User A's submission
    const idA = sub1.body.data.submission._id;
    const forbiddenGet = await userB.get(`/api/submissions/${idA}`);
    expect(forbiddenGet.status).toBe(403);

    const forbiddenPatch = await userB
      .patch(`/api/submissions/${idA}`)
      .send({ yearAtAGlance: makeWords(55) });
    expect(forbiddenPatch.status).toBe(403);

    // User B cannot access /api/admin or /api/reports
    const forbiddenAdmin = await userB.get('/api/admin/submissions');
    expect(forbiddenAdmin.status).toBe(403);
    const forbiddenReports = await userB.get('/api/reports/summary');
    expect(forbiddenReports.status).toBe(403);
  });

  it('supports sub-items, submission validation, full admin review history, and reports', async () => {
    const { agent: userAgent } = await registerAndAgent('eee@tce.edu', 'SDG Coordinator', 'EEE');
    const adminAgent = await createAdminAndLogin();
    const sectorAgent = await createSectorAndLogin('SDG Coordinator', 'sector.sdg@tce.edu');

    const createRes = await userAgent.post('/api/submissions').send({
      title: 'EEE Annual Newsletter',
      description: 'Highlights and outcomes from the SDG Coordinator sector.',
      yearAtAGlance: makeWords(40), // invalid for submit, valid for draft
    });
    const submissionId = createRes.body.data.submission._id;

    // Add event, achievement, and photograph
    const eventRes = await userAgent.post(`/api/events/${submissionId}`).send({
      date: '2026-02-14',
      title: 'National Symposium on Smart Grids',
      venue: 'TCE EEE Seminar Hall',
      organisingInstitution: 'Department of EEE, TCE',
      keyPersons: 'Dr. Ramesh Kumar',
      designations: 'Chief Engineer, TANGEDCO',
      participantsBeneficiaries: '180 students and faculty',
      outcome: 'Collaborative capstone projects initiated with industry mentors.',
    });
    expect(eventRes.status).toBe(201);

    const achRes = await userAgent.post(`/api/achievements/${submissionId}`).send({
      achievementTitle: 'Best Paper Award at IEEE Conference',
      date: '2026-04-05',
      recipientName: 'Dr. S. Meenakshi',
      designation: 'Assistant Professor',
      awardingInstitution: 'IEEE Madras Section',
      rankPrize: 'First Prize',
      place: 'Chennai',
      description: 'Recognized for novel microgrid stability algorithm.',
    });
    expect(achRes.status).toBe(201);

    const photoRes = await userAgent.post(`/api/photographs/${submissionId}`).send({
      date: '2026-02-14',
      title: 'Symposium Inaugural Address',
      venue: 'EEE Seminar Hall',
      namesAndDesignations: 'Dr. Ramesh Kumar addressing participants',
      significance: 'Keynote session opening annual technical symposium',
      caption: makeWords(24),
      originalFileUrl: 'https://res.cloudinary.com/demo/image/upload/eee-symposium.jpg',
      publicId: 'tce/photos/eee-symposium',
      fileSize: 2500000,
      mimeType: 'image/jpeg',
      width: 2400,
      height: 1600,
    });
    expect(photoRes.status).toBe(201);

    // Submitting with 40 words fails
    const badSubmit = await userAgent
      .post(`/api/submissions/${submissionId}/submit`)
      .send({ verificationConfirmed: true });
    expect(badSubmit.status).toBe(400);

    // Attach required one-page Word document metadata and fix Year at a Glance to 60 words
    await Submission.findByIdAndUpdate(submissionId, {
      $set: {
        wordDocument: {
          originalFileName: 'EEE_2026.docx',
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          fileSize: 120000,
          fileUrl: 'https://res.cloudinary.com/demo/raw/upload/eee-2026.docx',
          publicId: 'tce/docs/eee-2026',
          pageCount: 1,
          isA4Size: true,
        },
      },
    });
    await userAgent
      .patch(`/api/submissions/${submissionId}`)
      .send({ yearAtAGlance: makeWords(60) });
    const goodSubmit = await userAgent
      .post(`/api/submissions/${submissionId}/submit`)
      .send({ verificationConfirmed: true });
    expect(goodSubmit.status).toBe(200);
    expect(goodSubmit.body.data.submission.submissionStatus)
      .toBe(SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION);

    await sectorAgent.post(`/api/sector/submissions/${submissionId}/review`)
      .send({ action: 'START_REVIEW' })
      .expect(200);
    await sectorAgent.post(`/api/sector/submissions/${submissionId}/review`)
      .send({ action: 'VERIFY' })
      .expect(200);

    const review3 = await adminAgent
      .patch(`/api/admin/submissions/${submissionId}/review`)
      .send({ newStatus: SUBMISSION_STATUSES.APPROVED, remarks: 'Verified for print.' });
    expect(review3.status).toBe(200);

    // ReviewLog preserves the user, sector, and Admin actions.
    const logsRes = await adminAgent.get(`/api/admin/submissions/${submissionId}/logs`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.logs).toHaveLength(4);

    // Reports reflect the approved submission and embedded counts
    const summaryRes = await adminAgent.get('/api/reports/summary');
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.report.totalSubmissions).toBe(1);
    expect(summaryRes.body.data.report.totalEvents).toBe(1);
    expect(summaryRes.body.data.report.totalAchievements).toBe(1);
    expect(summaryRes.body.data.report.totalPhotographs).toBe(1);
    expect(summaryRes.body.data.report.byStatus.APPROVED).toBe(1);

    const categoryRes = await adminAgent.get('/api/reports/by-category');
    expect(categoryRes.status).toBe(200);
    expect(categoryRes.body.data.breakdown).toHaveLength(18);
    const sdgRow = categoryRes.body.data.breakdown.find(
      (r) => r.designatedCategory === 'SDG Coordinator',
    );
    expect(sdgRow.approved).toBe(1);
  });
});
