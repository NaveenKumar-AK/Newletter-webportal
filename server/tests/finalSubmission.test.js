import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Submission, DOCX_MIME } from '../models/Submission.js';
import { ReviewLog } from '../models/ReviewLog.js';
import { ROLES, ACCOUNT_STATUSES, SUBMISSION_STATUSES } from '../constants/submissionStatus.js';
import bcrypt from 'bcrypt';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_final_submit';

function makeWords(count) {
  return Array.from({ length: count }, (_, i) => `word${i + 1}`).join(' ');
}

function sampleWordDocument() {
  return {
    originalFileName: 'CSE_Newsletter_2026.docx',
    mimeType: DOCX_MIME,
    fileSize: 98000,
    fileUrl: 'https://res.cloudinary.com/demo/raw/upload/cse-2026.docx',
    publicId: 'tce/docs/cse-2026',
    pageCount: 1,
    isA4Size: true,
    warnings: [],
  };
}

describe('Module 11: Final Submission Validation, Idempotency & Review History', () => {
  const app = createApp({ rateLimiter: null });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'module-11-final-submission-secret-32-chars';
    await connectDatabase(TEST_MONGO_URI);
    await User.syncIndexes();
    await Submission.syncIndexes();
    await ReviewLog.syncIndexes();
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

  async function registerAndLogin(email, dept = 'Department of CSE') {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({
      departmentUnitName: dept,
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Kavitha',
      designation: 'Professor',
      officialEmail: email,
      password: 'Password@123',
      confirmPassword: 'Password@123',
    });
    expect(res.status).toBe(201);
    return agent;
  }

  async function createAdminAgent() {
    const passwordHash = await bcrypt.hash('AdminPass@123', 10);
    await User.create({
      departmentUnitName: 'Editorial Board',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Newsletter Chief Editor',
      designation: 'Editor-in-Chief',
      officialEmail: 'editor11@tce.edu',
      passwordHash,
      role: ROLES.ADMIN,
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
    });
    const adminAgent = request.agent(app);
    const loginRes = await adminAgent.post('/api/auth/login').send({
      officialEmail: 'editor11@tce.edu',
      password: 'AdminPass@123',
    });
    expect(loginRes.status).toBe(200);
    return adminAgent;
  }

  async function createSectorAdminAgent() {
    const password = 'SectorPassword@123';
    await User.create({
      departmentUnitName: 'Dean Academics',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Sector Reviewer',
      designation: 'Sector Administrator',
      officialEmail: 'sector11@tce.edu',
      passwordHash: await bcrypt.hash(password, 10),
      role: ROLES.SECTOR_ADMIN,
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
    });
    const sectorAgent = request.agent(app);
    const loginRes = await sectorAgent.post('/api/auth/login').send({
      officialEmail: 'sector11@tce.edu',
      password,
      portalRole: ROLES.SECTOR_ADMIN,
    });
    expect(loginRes.status).toBe(200);
    return sectorAgent;
  }

  it('rejects submission without verification checkbox or missing Year at a Glance / Word document', async () => {
    const userAgent = await registerAndLogin('cse11@tce.edu');
    const createRes = await userAgent.post('/api/submissions').send({
      yearAtAGlance: makeWords(25),
    });
    expect(createRes.status).toBe(201);
    const submissionId = createRes.body.data.submission._id;

    // 1. Missing verificationConfirmed -> 400
    const noVerify = await userAgent
      .post(`/api/submissions/${submissionId}/submit`)
      .send({ verificationConfirmed: false });
    expect(noVerify.status).toBe(400);

    // 2. Checked verificationConfirmed, but invalid Year at a Glance & missing Word doc -> 400 with section errors
    const incompleteSubmit = await userAgent
      .post(`/api/submissions/${submissionId}/submit`)
      .send({ verificationConfirmed: true });
    expect(incompleteSubmit.status).toBe(400);
    const errorSections = (incompleteSubmit.body.errors || []).map((e) => e.section);
    expect(errorSections).toContain('unitDetails');
    expect(errorSections).toContain('document');
  });

  it('submits validly with optional 0 events/achievements, handles Idempotency-Key retries safely, and locks post-submission edits', async () => {
    const userAgent = await registerAndLogin('it11@tce.edu', 'Department of IT');
    const otherAgent = await registerAndLogin('mech11@tce.edu', 'Department of MECH');
    await createAdminAgent();
    const sectorAgent = await createSectorAdminAgent();

    const createRes = await userAgent.post('/api/submissions').send({
      title: 'IT Annual Newsletter',
      description: 'Department highlights for the 2026 annual newsletter.',
      yearAtAGlance: makeWords(58),
    });
    const submissionId = createRes.body.data.submission._id;

    // Attach required one-page Word document; leave Events & Achievements empty (no artificial minimum counts)
    await Submission.findByIdAndUpdate(submissionId, {
      $set: { wordDocument: sampleWordDocument() },
    });

    const idempotencyKey = 'idem-submit-key-001';
    const submitRes = await userAgent
      .post(`/api/submissions/${submissionId}/submit`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ verificationConfirmed: true, idempotencyKey });

    expect(submitRes.status).toBe(200);
    expect(submitRes.body.message).toBe(
      'Your Annual Newsletter 2026 submission has been successfully submitted.',
    );
    expect(submitRes.body.data.submission.submissionStatus)
      .toBe(SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION);
    expect(submitRes.body.data.submission.submittedAt).toBeTruthy();
    expect(submitRes.body.data.submission.verificationConfirmed).toBe(true);

    // Retry with matching Idempotency-Key returns safe 200 idempotent response
    const retryRes = await userAgent
      .post(`/api/submissions/${submissionId}/submit`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ verificationConfirmed: true, idempotencyKey });
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.submission._id).toBe(submissionId);

    // Duplicate click/submit without matching Idempotency-Key is blocked
    const dupRes = await userAgent
      .post(`/api/submissions/${submissionId}/submit`)
      .set('Idempotency-Key', 'idem-submit-key-DIFFERENT')
      .send({ verificationConfirmed: true });
    expect(dupRes.status).toBe(400);

    // Editing while awaiting sector verification is blocked.
    const editWhileSubmitted = await userAgent
      .patch(`/api/submissions/${submissionId}`)
      .send({ yearAtAGlance: makeWords(60) });
    expect(editWhileSubmitted.status).toBe(400);

    await sectorAgent.post(`/api/sector/submissions/${submissionId}/review`)
      .send({ action: 'START_REVIEW' })
      .expect(200);
    await sectorAgent.post(`/api/sector/submissions/${submissionId}/review`)
      .send({
        action: 'REQUEST_USER_CHANGES',
        remarks: 'Clarify workshop dates in summary.',
      })
      .expect(200);

    // Owner can inspect full review logs; other user receives 403 IDOR block.
    const ownerLogs = await userAgent.get(`/api/submissions/${submissionId}/logs`);
    expect(ownerLogs.status).toBe(200);
    expect(ownerLogs.body.data.logs).toHaveLength(3);
    expect(ownerLogs.body.data.logs[0].remarks).toBe('Clarify workshop dates in summary.');

    const otherLogs = await otherAgent.get(`/api/submissions/${submissionId}/logs`);
    expect(otherLogs.status).toBe(403);

    // Editing is permitted again only after the sector administrator requests changes.
    const reviseRes = await userAgent
      .patch(`/api/submissions/${submissionId}`)
      .send({ yearAtAGlance: makeWords(62) });
    expect(reviseRes.status).toBe(200);

    const resubmit = await userAgent
      .post(`/api/submissions/${submissionId}/submit`)
      .set('Idempotency-Key', 'idem-submit-key-002')
      .send({ verificationConfirmed: true });
    expect(resubmit.status).toBe(200);
    expect(resubmit.body.data.submission.submissionStatus)
      .toBe(SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION);
  });
});
