import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { User } from '../models/User.js';
import { Submission } from '../models/Submission.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_security_audit';

describe('Module 15: Security Controls, CORS, Rate Limiting, Sanitization & Health Readiness', () => {
  beforeAll(async () => {
    process.env.JWT_SECRET = 'module-15-security-audit-secret-key-32-chars';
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

  it('sets Helmet headers, hides X-Powered-By, rejects disallowed CORS origins, and permits Idempotency-Key preflight', async () => {
    const app = createApp({ rateLimiter: null });

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.headers['x-powered-by']).toBeUndefined();
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.body.data.database.connected).toBe(true);
    expect(health.body.data.categoriesCount).toBe(18);

    // Allowed CORS preflight including Idempotency-Key header
    const okPreflight = await request(app)
      .options('/api/submissions/657f1f77bcf86cd799439022/submit')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'Content-Type, Idempotency-Key');
    expect(okPreflight.status).toBe(204);
    expect(okPreflight.headers['access-control-allow-credentials']).toBe('true');
    expect(okPreflight.headers['access-control-allow-headers']).toContain('Idempotency-Key');

    // Disallowed origin rejected with 403
    const blockedOrigin = await request(app)
      .get('/api/health')
      .set('Origin', 'https://malicious-attacker.example.com');
    expect(blockedOrigin.status).toBe(403);
  });

  it('enforces API rate limiting (429) and strips NoSQL $ operators & <script> tags', async () => {
    const tightLimiter = createRateLimiter({ windowMs: 60_000, max: 3 });
    const app = createApp({ rateLimiter: tightLimiter });

    const r1 = await request(app).get('/api/health');
    const r2 = await request(app).get('/api/health');
    const r3 = await request(app).get('/api/health');
    const r4 = await request(app).get('/api/health');
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);
    expect(r4.status).toBe(429);

    // Script & MongoDB $-key sanitization on unthrottled instance
    const cleanApp = createApp({ rateLimiter: null });
    const agent = request.agent(cleanApp);
    const reg = await agent.post('/api/auth/register').send({
      departmentUnitName: 'CSE <script>alert(1)</script> Unit',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Security',
      designation: 'Professor',
      officialEmail: 'sec15@tce.edu',
      password: 'Password@123',
      $gt: '',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.departmentUnitName).not.toContain('<script>');
    expect(reg.body.data.user.passwordHash).toBeUndefined();
  });
});
