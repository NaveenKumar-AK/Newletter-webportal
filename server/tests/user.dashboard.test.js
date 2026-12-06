import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Submission } from '../models/Submission.js';
import { SUBMISSION_STATUSES } from '../constants/submissionStatus.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_dashboard';

function makeWords(count) {
  return Array.from({ length: count }, (_, i) => `item${i + 1}`).join(' ');
}

describe('Module 06: User Dashboard Stats & Paginated Submissions API', () => {
  const app = createApp({ rateLimiter: null });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'module-06-dashboard-test-secret-minimum-32-chars';
    await connectDatabase(TEST_MONGO_URI);
    await User.syncIndexes();
    await Submission.syncIndexes();
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Submission.deleteMany({})]);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });

  async function registerUserAgent(email, unit) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({
      departmentUnitName: unit,
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Coordinator',
      designation: 'Professor',
      officialEmail: email,
      password: 'StrongPassword#2026',
      confirmPassword: 'StrongPassword#2026',
    });
    expect(res.status).toBe(201);
    return { agent, userId: res.body.data.user._id };
  }

  it('computes accurate department-scoped statistics and pagination without leaking other departments', async () => {
    const { agent: agentA, userId: userAId } = await registerUserAgent('deptA@tce.edu', 'Dept A');
    const { userId: userBId } = await registerUserAgent('deptB@tce.edu', 'Dept B');

    await Submission.create([
      {
        userId: userAId,
        departmentUnit: 'Dept A',
        designatedCategory: 'Dean Academics',
        submissionStatus: SUBMISSION_STATUSES.DRAFT,
      },
      {
        userId: userAId,
        departmentUnit: 'Dept A',
        designatedCategory: 'Dean Academics',
        yearAtAGlance: makeWords(55),
        submissionStatus: SUBMISSION_STATUSES.SUBMITTED,
      },
      {
        userId: userAId,
        departmentUnit: 'Dept A',
        designatedCategory: 'Dean Academics',
        yearAtAGlance: makeWords(55),
        submissionStatus: SUBMISSION_STATUSES.UNDER_REVIEW,
      },
      {
        userId: userAId,
        departmentUnit: 'Dept A',
        designatedCategory: 'Dean Academics',
        yearAtAGlance: makeWords(55),
        submissionStatus: SUBMISSION_STATUSES.CHANGES_REQUESTED,
      },
      {
        userId: userAId,
        departmentUnit: 'Dept A',
        designatedCategory: 'Dean Academics',
        yearAtAGlance: makeWords(55),
        submissionStatus: SUBMISSION_STATUSES.APPROVED,
      },
      // Another department's submission must NOT be included in Dept A's stats or list
      {
        userId: userBId,
        departmentUnit: 'Dept B',
        designatedCategory: 'Dean Academics',
        yearAtAGlance: makeWords(55),
        submissionStatus: SUBMISSION_STATUSES.APPROVED,
      },
    ]);

    const statsRes = await agentA.get('/api/submissions/stats');
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.stats).toEqual({
      totalSubmissions: 5,
      draftSubmissions: 1,
      pendingReview: 2,
      approvedSubmissions: 1,
      changesRequested: 1,
      rejectedSubmissions: 0,
    });

    const page1 = await agentA.get('/api/submissions?page=1&limit=2');
    expect(page1.status).toBe(200);
    expect(page1.body.data.submissions).toHaveLength(2);
    expect(page1.body.data.pagination).toEqual({
      page: 1,
      limit: 2,
      totalItems: 5,
      totalPages: 3,
    });

    const page3 = await agentA.get('/api/submissions?page=3&limit=2');
    expect(page3.status).toBe(200);
    expect(page3.body.data.submissions).toHaveLength(1);

    const filtered = await agentA.get('/api/submissions?status=CHANGES_REQUESTED');
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.submissions).toHaveLength(1);
    expect(filtered.body.data.submissions[0].submissionStatus).toBe('CHANGES_REQUESTED');
  });
});
