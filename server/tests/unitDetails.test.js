import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Submission } from '../models/Submission.js';
import { countWords, normalizeTextWhitespace } from '../utils/wordCount.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_unit_details';

function makeWords(count, separator = ' ') {
  return Array.from({ length: count }, (_, i) => `word${i + 1}`).join(separator);
}

describe('Module 07: Unit Details, Year at a Glance Word Bounds & Draft Persistence', () => {
  const app = createApp({ rateLimiter: null });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'module-07-unit-details-test-secret-32-chars';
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

  it('counts words consistently while normalizing repeated spaces and newlines', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   \n\t   ')).toBe(0);
    expect(countWords('one   two\n\nthree\t\tfour   ')).toBe(4);
    expect(normalizeTextWhitespace('  alpha   beta\n gamma  ')).toBe('alpha beta gamma');
    expect(countWords(makeWords(50, '   '))).toBe(50);
    expect(countWords(makeWords(65, ' \n '))).toBe(65);
  });

  it('persists partial drafts and enforces 50–70 words on backend when validating Unit Details', async () => {
    const agent = request.agent(app);
    const reg = await agent.post('/api/auth/register').send({
      departmentUnitName: 'Department of CSE',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Kavitha',
      designation: 'Professor & Head',
      officialEmail: 'cse.unitdetails@tce.edu',
      password: 'StrongPassword#2026',
      confirmPassword: 'StrongPassword#2026',
    });
    expect(reg.status).toBe(201);

    // Partial draft (35 words) saves cleanly when validateUnitDetails is false
    const draftRes = await agent.post('/api/submissions').send({
      departmentUnit: 'Department of CSE',
      inChargeName: 'Dr. Kavitha',
      designation: 'Professor & Head',
      designatedCategory: 'Dean Academics',
      yearAtAGlance: makeWords(35),
      validateUnitDetails: false,
    });
    expect(draftRes.status).toBe(201);
    const id = draftRes.body.data.submission._id;
    expect(draftRes.body.data.submission.inChargeName).toBe('Dr. Kavitha');

    // 35 words fails backend validation when proceeding (validateUnitDetails: true)
    const invalid35 = await agent.patch(`/api/submissions/${id}`).send({
      departmentUnit: 'Department of CSE',
      inChargeName: 'Dr. Kavitha',
      designation: 'Professor & Head',
      yearAtAGlance: makeWords(35),
      validateUnitDetails: true,
    });
    expect(invalid35.status).toBe(400);

    // 75 words fails backend validation when proceeding
    const invalid75 = await agent.patch(`/api/submissions/${id}`).send({
      departmentUnit: 'Department of CSE',
      inChargeName: 'Dr. Kavitha',
      designation: 'Professor & Head',
      yearAtAGlance: makeWords(75),
      validateUnitDetails: true,
    });
    expect(invalid75.status).toBe(400);

    // 50 words (with repeated spaces) succeeds backend validation
    const valid50 = await agent.patch(`/api/submissions/${id}`).send({
      departmentUnit: 'Department of CSE',
      inChargeName: 'Dr. Kavitha',
      designation: 'Professor & Head',
      yearAtAGlance: makeWords(50, '   '),
      validateUnitDetails: true,
    });
    expect(valid50.status).toBe(200);

    // 65 words succeeds backend validation and restores on GET
    const valid65 = await agent.patch(`/api/submissions/${id}`).send({
      departmentUnit: 'Department of CSE',
      inChargeName: 'Dr. S. Kavitha',
      designation: 'Professor & Head',
      yearAtAGlance: makeWords(65),
      validateUnitDetails: true,
    });
    expect(valid65.status).toBe(200);

    const fetched = await agent.get(`/api/submissions/${id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.data.submission.inChargeName).toBe('Dr. S. Kavitha');
    expect(countWords(fetched.body.data.submission.yearAtAGlance)).toBe(65);
  });
});
