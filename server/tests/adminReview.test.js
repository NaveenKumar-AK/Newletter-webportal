import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Submission, DOCX_MIME } from '../models/Submission.js';
import { Notification } from '../models/Notification.js';
import { setEmailSender } from '../services/email.service.js';
import { ACCOUNT_STATUSES, ROLES, SUBMISSION_STATUSES } from '../constants/submissionStatus.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_admin_review';

function makeWords(count) {
  return Array.from({ length: count }, (_, i) => `term${i + 1}`).join(' ');
}

function sampleWordDoc() {
  return {
    originalFileName: 'Dept_Summary_2026.docx',
    mimeType: DOCX_MIME,
    fileSize: 95000,
    fileUrl: 'https://res.cloudinary.com/demo/raw/upload/dept-summary.docx',
    publicId: 'tce/docs/dept-summary',
    pageCount: 1,
    isA4Size: true,
    warnings: [],
  };
}

describe('Module 13: Admin Review, Approval, Rejection, Corrections & User Notifications', () => {
  const app = createApp({ rateLimiter: null });
  let sentEmails = [];

  beforeAll(async () => {
    process.env.JWT_SECRET = 'module-13-admin-review-secret-32-chars-long';
    await connectDatabase(TEST_MONGO_URI);
    await User.syncIndexes();
    await Submission.syncIndexes();
    await Notification.syncIndexes();
  });

  beforeEach(async () => {
    sentEmails = [];
    setEmailSender(async (payload) => {
      sentEmails.push(payload);
      return { delivered: true, messageId: `mock-${sentEmails.length}` };
    });
    await User.deleteMany({});
    await Submission.deleteMany({});
    await Notification.deleteMany({});
    await mongoose.connection.db.collection('reviewlogs').deleteMany({});
  });

  afterAll(async () => {
    setEmailSender(null);
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });

  async function registerDeptUser(email = 'cse13@tce.edu', unit = 'Department of CSE') {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({
      departmentUnitName: unit,
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Kavitha',
      designation: 'Professor',
      officialEmail: email,
      password: 'Password@123',
    });
    expect(res.status).toBe(201);
    return { agent, user: res.body.data.user };
  }

  async function createAdminAgent(email = 'admin13@tce.edu', status = ACCOUNT_STATUSES.ACTIVE) {
    const password = 'AdminStrongPassword#2026';
    const passwordHash = await bcrypt.hash(password, 10);
    const adminUser = await User.create({
      departmentUnitName: 'Editorial Office',
      designatedCategory: 'Registrar',
      inChargeName: 'Chief Editor',
      designation: 'Registrar',
      officialEmail: email,
      passwordHash,
      role: ROLES.ADMIN,
      accountStatus: status,
    });
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ officialEmail: email, password });
    return { agent, adminUser };
  }

  it('prevents self-review, unauthorized transitions, and empty remarks on Reject / Request Corrections', async () => {
    const { agent: userAgent, user } = await registerDeptUser('cse.self@tce.edu');
    const { agent: adminAgent, adminUser } = await createAdminAgent();

    // Admin cannot approve a submission belonging to the same admin userId
    const adminOwnSub = await Submission.create({
      userId: adminUser._id,
      departmentUnit: 'Editorial Office',
      designatedCategory: 'Registrar',
      inChargeName: 'Chief Editor',
      designation: 'Registrar',
      reportingYear: 2026,
      yearAtAGlance: makeWords(55),
      submissionStatus: SUBMISSION_STATUSES.SUBMITTED,
      wordDocument: sampleWordDoc(),
      verificationConfirmed: true,
    });

    const selfApprove = await adminAgent
      .patch(`/api/admin/submissions/${adminOwnSub._id}/review`)
      .send({ newStatus: SUBMISSION_STATUSES.APPROVED });
    expect(selfApprove.status).toBe(403);

    // Regular USER cannot approve/reject any submission
    const userSubRes = await userAgent
      .post('/api/submissions')
      .send({ yearAtAGlance: makeWords(55) });
    const subId = userSubRes.body.data.submission._id;
    await Submission.findByIdAndUpdate(subId, { $set: { wordDocument: sampleWordDoc() } });
    await userAgent
      .post(`/api/submissions/${subId}/submit`)
      .send({ verificationConfirmed: true });

    const userAttemptReview = await userAgent
      .patch(`/api/admin/submissions/${subId}/review`)
      .send({ newStatus: SUBMISSION_STATUSES.APPROVED });
    expect(userAttemptReview.status).toBe(403);

    // Reject & Changes Requested enforce non-empty remarks
    const emptyReject = await adminAgent
      .patch(`/api/admin/submissions/${subId}/review`)
      .send({ newStatus: SUBMISSION_STATUSES.REJECTED, remarks: '   ' });
    expect(emptyReject.status).toBe(400);

    const emptyChanges = await adminAgent
      .patch(`/api/admin/submissions/${subId}/review`)
      .send({ newStatus: SUBMISSION_STATUSES.CHANGES_REQUESTED, remarks: '' });
    expect(emptyChanges.status).toBe(400);

    // Deactivated/suspended admin cannot change review records even with existing session cookie
    await User.findByIdAndUpdate(adminUser._id, {
      $set: { accountStatus: ACCOUNT_STATUSES.SUSPENDED },
    });
    const suspendedAdminApprove = await adminAgent
      .patch(`/api/admin/submissions/${subId}/review`)
      .send({ newStatus: SUBMISSION_STATUSES.APPROVED });
    expect(suspendedAdminApprove.status).toBe(403);

    // Validation summary included on admin detail lookup
    await User.findByIdAndUpdate(adminUser._id, {
      $set: { accountStatus: ACCOUNT_STATUSES.ACTIVE },
    });
    const detailRes = await adminAgent.get(`/api/admin/submissions/${subId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.validationSummary.allValid).toBe(true);
    expect(detailRes.body.data.submission.userId._id).toBe(user._id);
  });

  it('handles Under Review -> Request Corrections -> Resubmit -> Approve with notifications & emails', async () => {
    const { agent: userAgent } = await registerDeptUser('it13@tce.edu', 'Department of IT');
    const { agent: otherUserAgent } = await registerDeptUser('mech13@tce.edu', 'Department of MECH');
    const { agent: adminAgent, adminUser } = await createAdminAgent();

    const createRes = await userAgent
      .post('/api/submissions')
      .send({ yearAtAGlance: makeWords(55) });
    const subId = createRes.body.data.submission._id;
    await Submission.findByIdAndUpdate(subId, { $set: { wordDocument: sampleWordDoc() } });

    // 1. User submits -> triggers SUBMISSION_RECEIVED notification & email
    const submitRes = await userAgent
      .post(`/api/submissions/${subId}/submit`)
      .send({ verificationConfirmed: true });
    expect(submitRes.status).toBe(200);

    // 2. Admin marks UNDER_REVIEW -> triggers UNDER_REVIEW notification & email
    const underReviewRes = await adminAgent
      .patch(`/api/admin/submissions/${subId}/review`)
      .send({ newStatus: SUBMISSION_STATUSES.UNDER_REVIEW, remarks: 'Review started.' });
    expect(underReviewRes.status).toBe(200);

    // 3. Admin requests corrections -> preserves files & history, unlocks owner edits
    const changesRes = await adminAgent
      .patch(`/api/admin/submissions/${subId}/review`)
      .send({
        newStatus: SUBMISSION_STATUSES.CHANGES_REQUESTED,
        remarks: 'Update guest details in Year at a Glance.',
      });
    expect(changesRes.status).toBe(200);
    expect(changesRes.body.data.submission.wordDocument.originalFileName).toBe(
      'Dept_Summary_2026.docx',
    );

    // Owner can edit & resubmit, retaining previous ReviewLog entries
    const editRes = await userAgent
      .patch(`/api/submissions/${subId}`)
      .send({ yearAtAGlance: makeWords(60) });
    expect(editRes.status).toBe(200);

    const resubmitRes = await userAgent
      .post(`/api/submissions/${subId}/submit`)
      .send({ verificationConfirmed: true });
    expect(resubmitRes.status).toBe(200);

    // 4. Admin approves
    const approveRes = await adminAgent
      .patch(`/api/admin/submissions/${subId}/review`)
      .send({ newStatus: SUBMISSION_STATUSES.APPROVED, remarks: 'Ready for print.' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.submission.submissionStatus).toBe(SUBMISSION_STATUSES.APPROVED);
    expect(String(approveRes.body.data.submission.reviewedBy)).toBe(String(adminUser._id));
    expect(approveRes.body.data.submission.reviewedAt).toBeTruthy();

    // Terminal status rule: cannot transition APPROVED -> REJECTED
    const invalidPostApprove = await adminAgent
      .patch(`/api/admin/submissions/${subId}/review`)
      .send({ newStatus: SUBMISSION_STATUSES.REJECTED, remarks: 'Too late' });
    expect(invalidPostApprove.status).toBe(400);

    // Verify full ReviewLog history preserved (3 transitions)
    const logsRes = await adminAgent.get(`/api/admin/submissions/${subId}/logs`);
    expect(logsRes.body.data.logs).toHaveLength(3);

    // Verify all 5 notifications delivered in dashboard & email (2x SUBMISSION_RECEIVED + UNDER_REVIEW + CHANGES_REQUESTED + APPROVED)
    const notifRes = await userAgent.get('/api/users/notifications');
    expect(notifRes.status).toBe(200);
    const notifTypes = notifRes.body.data.notifications.map((n) => n.type);
    expect(notifTypes).toContain('SUBMISSION_RECEIVED');
    expect(notifTypes).toContain('UNDER_REVIEW');
    expect(notifTypes).toContain('CHANGES_REQUESTED');
    expect(notifTypes).toContain('APPROVED');
    expect(notifRes.body.data.unreadCount).toBe(5);
    expect(sentEmails).toHaveLength(5);

    // Other user cannot mark owner's notification as read
    const firstNotifId = notifRes.body.data.notifications[0]._id;
    expect(
      (await otherUserAgent.patch(`/api/users/notifications/${firstNotifId}/read`)).status,
    ).toBe(404);

    // Owner marks single notification read & all read
    expect(
      (await userAgent.patch(`/api/users/notifications/${firstNotifId}/read`)).status,
    ).toBe(200);
    expect((await userAgent.patch('/api/users/notifications/read-all')).status).toBe(200);
    const afterRead = await userAgent.get('/api/users/notifications');
    expect(afterRead.body.data.unreadCount).toBe(0);
  });

  it('preserves supporting files and history upon Rejection and emits REJECTED notification', async () => {
    const { agent: userAgent } = await registerDeptUser('ece13@tce.edu', 'Department of ECE');
    const { agent: adminAgent } = await createAdminAgent();

    const createRes = await userAgent
      .post('/api/submissions')
      .send({ yearAtAGlance: makeWords(55) });
    const subId = createRes.body.data.submission._id;
    await Submission.findByIdAndUpdate(subId, { $set: { wordDocument: sampleWordDoc() } });
    await userAgent
      .post(`/api/submissions/${subId}/submit`)
      .send({ verificationConfirmed: true });

    const rejectRes = await adminAgent
      .patch(`/api/admin/submissions/${subId}/review`)
      .send({
        newStatus: SUBMISSION_STATUSES.REJECTED,
        remarks: 'Duplicate reporting unit.',
      });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.submission.submissionStatus).toBe(SUBMISSION_STATUSES.REJECTED);
    expect(rejectRes.body.data.submission.wordDocument.originalFileName).toBe(
      'Dept_Summary_2026.docx',
    );

    const logsRes = await adminAgent.get(`/api/admin/submissions/${subId}/logs`);
    expect(logsRes.body.data.logs).toHaveLength(1);
    expect(logsRes.body.data.logs[0].newStatus).toBe(SUBMISSION_STATUSES.REJECTED);
    expect(logsRes.body.data.logs[0].remarks).toBe('Duplicate reporting unit.');

    const notifRes = await userAgent.get('/api/users/notifications');
    expect(notifRes.body.data.notifications.some((n) => n.type === 'REJECTED')).toBe(true);
  });
});
