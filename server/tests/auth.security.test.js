import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { PasswordResetToken } from '../models/PasswordResetToken.js';
import { ACCOUNT_STATUSES, ROLES } from '../constants/submissionStatus.js';
import { setEmailSender } from '../services/email.service.js';
import { env } from '../config/env.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_auth';

describe('Module 05: Authentication, RBAC, Remember Me & Password Reset', () => {
  const app = createApp({ rateLimiter: null });
  const testSecret = 'module-05-auth-test-secret-minimum-32-chars';

  beforeAll(async () => {
    process.env.JWT_SECRET = testSecret;
    await connectDatabase(TEST_MONGO_URI);
    await User.syncIndexes();
    await PasswordResetToken.syncIndexes();
  });

  beforeEach(async () => {
    setEmailSender(null);
    await Promise.all([User.deleteMany({}), PasswordResetToken.deleteMany({})]);
  });

  afterAll(async () => {
    setEmailSender(null);
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });

  it('validates strong password & confirmPassword, prevents duplicate emails, and assigns USER role', async () => {
    const weakPasswordRes = await request(app).post('/api/auth/register').send({
      departmentUnitName: 'CSE',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Anand',
      designation: 'Professor',
      officialEmail: 'cse@tce.edu',
      password: 'weak',
      confirmPassword: 'weak',
    });
    expect(weakPasswordRes.status).toBe(400);

    const mismatchRes = await request(app).post('/api/auth/register').send({
      departmentUnitName: 'CSE',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Anand',
      designation: 'Professor',
      officialEmail: 'cse@tce.edu',
      password: 'StrongPassword#2026',
      confirmPassword: 'DifferentPassword#2026',
    });
    expect(mismatchRes.status).toBe(400);

    const okRes = await request(app).post('/api/auth/register').send({
      departmentUnitName: 'CSE',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Anand',
      designation: 'Professor',
      officialEmail: 'cse@tce.edu',
      password: 'StrongPassword#2026',
      confirmPassword: 'StrongPassword#2026',
    });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.user.role).toBe(ROLES.USER);

    const dupRes = await request(app).post('/api/auth/register').send({
      departmentUnitName: 'CSE 2',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Other',
      designation: 'Professor',
      officialEmail: 'cse@tce.edu',
      password: 'StrongPassword#2026',
      confirmPassword: 'StrongPassword#2026',
    });
    expect(dupRes.status).toBe(409);
  });

  it('handles user login, Remember Me extended session policy, wrong password, suspended account, and logout', async () => {
    const passwordHash = await bcrypt.hash('UserPass#2026', 10);
    const user = await User.create({
      departmentUnitName: 'IT',
      designatedCategory: 'Dean R & D',
      inChargeName: 'Dr. Meena',
      designation: 'Professor',
      officialEmail: 'it.head@tce.edu',
      passwordHash,
      role: ROLES.USER,
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
    });

    const wrongPassRes = await request(app).post('/api/auth/login').send({
      officialEmail: 'it.head@tce.edu',
      password: 'WrongPassword#2026',
      portalRole: ROLES.USER,
    });
    expect(wrongPassRes.status).toBe(401);

    const normalizedEmailRes = await request(app).post('/api/auth/login').send({
      officialEmail: '  IT.HEAD@TCE.EDU  ',
      password: 'UserPass#2026',
      portalRole: ROLES.USER,
    });
    expect(normalizedEmailRes.status).toBe(200);

    // Remember Me = true -> 30d extended session
    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      officialEmail: 'it.head@tce.edu',
      password: 'UserPass#2026',
      rememberMe: true,
      portalRole: ROLES.USER,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.sessionPolicy).toEqual({ rememberMe: true, expiresIn: '30d' });
    expect(loginRes.headers['set-cookie'][0]).toContain('HttpOnly');

    // Protected route works
    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);

    // Admin route blocked for USER
    const adminRes = await agent.get('/api/admin/submissions');
    expect(adminRes.status).toBe(403);

    // Logout clears session cookie
    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogoutMe = await agent.get('/api/auth/me');
    expect(afterLogoutMe.status).toBe(401);

    // Suspended user blocked from login
    user.accountStatus = ACCOUNT_STATUSES.SUSPENDED;
    await user.save();
    const suspendedRes = await request(app).post('/api/auth/login').send({
      officialEmail: 'it.head@tce.edu',
      password: 'UserPass#2026',
      portalRole: ROLES.USER,
    });
    expect(suspendedRes.status).toBe(403);
  });

  it('enforces Admin login separation, rejects expired JWT sessions, and blocks public admin signup', async () => {
    const adminHash = await bcrypt.hash('AdminPass#2026', 10);
    const admin = await User.create({
      departmentUnitName: 'Editorial Office',
      designatedCategory: 'Registrar',
      inChargeName: 'Chief Editor',
      designation: 'Registrar',
      officialEmail: 'admin@tce.edu',
      passwordHash: adminHash,
      role: ROLES.ADMIN,
    });

    // No public admin registration route exists
    const noAdminRegister = await request(app).post('/api/auth/admin/register').send({});
    expect(noAdminRegister.status).toBe(404);

    // Admin cannot sign in via USER portal login
    const crossPortalRes = await request(app).post('/api/auth/login').send({
      officialEmail: 'admin@tce.edu',
      password: 'AdminPass#2026',
      portalRole: ROLES.USER,
    });
    expect(crossPortalRes.status).toBe(403);

    // Admin signs in via ADMIN portal login
    const adminAgent = request.agent(app);
    const adminLoginRes = await adminAgent.post('/api/auth/login').send({
      officialEmail: 'admin@tce.edu',
      password: 'AdminPass#2026',
      portalRole: ROLES.ADMIN,
    });
    expect(adminLoginRes.status).toBe(200);
    expect(adminLoginRes.body.data.user.role).toBe(ROLES.ADMIN);

    const adminSubmissions = await adminAgent.get('/api/admin/submissions');
    expect(adminSubmissions.status).toBe(200);

    // Expired JWT token is rejected with 401
    const expiredToken = jwt.sign(
      { sub: String(admin._id), role: ROLES.ADMIN },
      testSecret,
      { expiresIn: -10, issuer: 'tce-newsletter-2026' },
    );
    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `${env.COOKIE_NAME}=${expiredToken}`);
    expect(expiredRes.status).toBe(401);
  });

  it('supports single-use expiring password reset tokens without exposing account existence', async () => {
    const sentEmails = [];
    setEmailSender(async (payload) => {
      sentEmails.push(payload);
      return { delivered: true };
    });

    const passwordHash = await bcrypt.hash('OldPass#2026', 10);
    await User.create({
      departmentUnitName: 'EEE',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Kumar',
      designation: 'Professor',
      officialEmail: 'eee.reset@tce.edu',
      passwordHash,
      role: ROLES.USER,
    });

    // Non-existent email returns identical generic 200 response
    const unknownRes = await request(app).post('/api/auth/forgot-password').send({
      officialEmail: 'doesnotexist@tce.edu',
    });
    expect(unknownRes.status).toBe(200);
    expect(sentEmails).toHaveLength(0);

    // Existing email returns identical generic 200 response and triggers reset email
    const knownRes = await request(app).post('/api/auth/forgot-password').send({
      officialEmail: 'eee.reset@tce.edu',
    });
    expect(knownRes.status).toBe(200);
    expect(knownRes.body.message).toBe(unknownRes.body.message);
    expect(sentEmails).toHaveLength(1);

    const token = new URL(sentEmails[0].resetUrl).searchParams.get('token');
    expect(token).toBeTruthy();

    // Reset password succeeds
    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token,
      newPassword: 'NewStrongPass#2026',
      confirmPassword: 'NewStrongPass#2026',
    });
    expect(resetRes.status).toBe(200);

    // Single-use token cannot be reused
    const reuseRes = await request(app).post('/api/auth/reset-password').send({
      token,
      newPassword: 'AnotherPass#2026',
      confirmPassword: 'AnotherPass#2026',
    });
    expect(reuseRes.status).toBe(400);

    // Old password fails, new password succeeds
    const oldLogin = await request(app).post('/api/auth/login').send({
      officialEmail: 'eee.reset@tce.edu',
      password: 'OldPass#2026',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({
      officialEmail: 'eee.reset@tce.edu',
      password: 'NewStrongPass#2026',
    });
    expect(newLogin.status).toBe(200);
  });
});
