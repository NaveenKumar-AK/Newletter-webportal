import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Submission, DOCX_MIME } from '../models/Submission.js';
import { Notification } from '../models/Notification.js';
import { ReviewLog } from '../models/ReviewLog.js';
import { SubmissionVersion } from '../models/SubmissionVersion.js';
import { ACCOUNT_STATUSES, ROLES, SUBMISSION_STATUSES } from '../constants/submissionStatus.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_sector_workflow';

function makeWords(count) {
  return Array.from({ length: count }, (_, index) => `newsletter${index}`).join(' ');
}

describe('Sector-admin newsletter verification workflow', () => {
  const app = createApp({ rateLimiter: null });
  let userAgent;
  let sectorAgent;
  let otherSectorAgent;
  let adminAgent;
  let sectorAdmin;
  let otherSectorAdmin;
  let admin;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'sector-workflow-test-secret-at-least-32-characters';
    await connectDatabase(TEST_MONGO_URI);
    await Promise.all([
      User.syncIndexes(),
      Submission.syncIndexes(),
      ReviewLog.syncIndexes(),
      Notification.syncIndexes(),
      SubmissionVersion.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Submission.deleteMany({}),
      ReviewLog.collection.deleteMany({}),
      Notification.deleteMany({}),
      SubmissionVersion.deleteMany({}),
    ]);
    const passwordHash = await bcrypt.hash('StrongPassword#2026', 10);
    sectorAdmin = await User.create({
      departmentUnitName: 'Dean Academics',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Sector Reviewer',
      designation: 'Sector Administrator',
      officialEmail: 'sector.academics@tce.edu',
      passwordHash,
      role: ROLES.SECTOR_ADMIN,
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
    });
    otherSectorAdmin = await User.create({
      departmentUnitName: 'Registrar',
      designatedCategory: 'Registrar',
      inChargeName: 'Other Reviewer',
      designation: 'Sector Administrator',
      officialEmail: 'sector.registrar@tce.edu',
      passwordHash,
      role: ROLES.SECTOR_ADMIN,
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
    });
    admin = await User.create({
      departmentUnitName: 'Editorial Office',
      designatedCategory: 'Registrar',
      inChargeName: 'Chief Editor',
      designation: 'Admin',
      officialEmail: 'admin@tce.edu',
      passwordHash,
      role: ROLES.ADMIN,
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
    });
    userAgent = request.agent(app);
    await userAgent.post('/api/auth/register').send({
      departmentUnitName: 'Department of CSE',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Unit Representative',
      designation: 'Professor',
      officialEmail: 'user@tce.edu',
      password: 'StrongPassword#2026',
    }).expect(201);
    sectorAgent = request.agent(app);
    await sectorAgent.post('/api/auth/login').send({
      officialEmail: sectorAdmin.officialEmail,
      password: 'StrongPassword#2026',
      portalRole: ROLES.SECTOR_ADMIN,
    }).expect(200);
    otherSectorAgent = request.agent(app);
    await otherSectorAgent.post('/api/auth/login').send({
      officialEmail: otherSectorAdmin.officialEmail,
      password: 'StrongPassword#2026',
      portalRole: ROLES.SECTOR_ADMIN,
    }).expect(200);
    adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/login').send({
      officialEmail: admin.officialEmail,
      password: 'StrongPassword#2026',
      portalRole: ROLES.ADMIN,
    }).expect(200);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });

  async function createReadyDraft(title = 'Original newsletter') {
    const user = await User.findOne({ officialEmail: 'user@tce.edu' });
    return Submission.create({
      userId: user._id,
      title,
      description: 'Initial newsletter description',
      departmentUnit: 'Department of CSE',
      inChargeName: 'Unit Representative',
      designation: 'Professor',
      designatedCategory: 'Dean Academics',
      reportingYear: 2026,
      yearAtAGlance: makeWords(55),
      wordDocument: {
        originalFileName: 'newsletter.docx',
        fileUrl: '/api/documents/file/000000000000000000000001',
        publicId: 'newsletter-doc',
        mimeType: DOCX_MIME,
        fileSize: 4096,
        pageCount: 1,
        isA4Size: true,
        warnings: [],
      },
    });
  }

  async function submitDraft(submissionId) {
    return userAgent.post(`/api/submissions/${submissionId}/submit`)
      .send({ verificationConfirmed: true })
      .expect(200);
  }

  it('isolates sector access and requires the sector stage before Admin review', async () => {
    const submission = await createReadyDraft();
    await submitDraft(submission._id);

    const persisted = await Submission.findById(submission._id);
    expect(persisted.submissionStatus).toBe(SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION);
    expect(String(persisted.sectorAdminId)).toBe(String(sectorAdmin._id));
    await expect(
      Notification.exists({ userId: sectorAdmin._id, type: 'SECTOR_SUBMISSION_RECEIVED' }),
    ).resolves.toBeTruthy();

    await adminAgent.patch(`/api/admin/submissions/${submission._id}/review`)
      .send({ newStatus: SUBMISSION_STATUSES.APPROVED })
      .expect(400);
    await userAgent.get(`/api/sector/submissions/${submission._id}`).expect(403);
    await otherSectorAgent.get(`/api/sector/submissions/${submission._id}`).expect(404);
    const assigned = await sectorAgent.get('/api/sector/submissions').expect(200);
    expect(assigned.body.data.submissions.map((item) => item._id)).toContain(String(submission._id));
    await sectorAgent.get(`/api/sector/submissions/${submission._id}`).expect(200);
    await sectorAgent.get(`/api/submissions/${submission._id}/logs`).expect(200);
    await sectorAgent.get(`/api/sector/submissions/${submission._id}/versions`).expect(200);
  });

  it('routes a newsletter to the sector administrator selected by the user', async () => {
    const submission = await createReadyDraft();
    await userAgent.patch(`/api/submissions/${submission._id}`)
      .send({ designatedCategory: 'Registrar' })
      .expect(200);
    await submitDraft(submission._id);

    const persisted = await Submission.findById(submission._id);
    expect(persisted.designatedCategory).toBe('Registrar');
    expect(String(persisted.sectorAdminId)).toBe(String(otherSectorAdmin._id));
    const assigned = await otherSectorAgent.get('/api/sector/submissions').expect(200);
    expect(assigned.body.data.submissions.map((item) => item._id))
      .toContain(String(submission._id));
    await sectorAgent.get(`/api/sector/submissions/${submission._id}`).expect(404);
  });

  it('records user and sector revisions, routes admin changes back to the sector, and publishes only after approval', async () => {
    const submission = await createReadyDraft();
    const eventResponse = await userAgent.post(`/api/events/${submission._id}`)
      .send({
        date: '2026-03-10',
        title: 'Original symposium',
        venue: 'Main Auditorium',
        organisingInstitution: 'Department of CSE',
        keyPersons: 'Faculty and student organizers',
        designations: 'Professor and student coordinators',
        participantsBeneficiaries: '150 students',
        outcome: 'Completed successfully with strong participation.',
      })
      .expect(201);
    const eventId = eventResponse.body.data.item._id;
    await submitDraft(submission._id);

    await sectorAgent.post(`/api/sector/submissions/${submission._id}/review`)
      .send({ action: 'START_REVIEW' })
      .expect(200);
    await sectorAgent.post(`/api/sector/submissions/${submission._id}/review`)
      .send({ action: 'REQUEST_USER_CHANGES', remarks: 'Please clarify the impact summary.' })
      .expect(200);
    await userAgent.patch(`/api/submissions/${submission._id}`)
      .send({ title: 'User revised newsletter', description: 'Updated and clarified description.' })
      .expect(200);
    const resubmission = await submitDraft(submission._id);
    expect(resubmission.body.data.submission.submissionStatus)
      .toBe(SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION);

    await sectorAgent.post(`/api/sector/submissions/${submission._id}/review`)
      .send({ action: 'START_REVIEW' })
      .expect(200);
    await sectorAgent.patch(`/api/events/${submission._id}/${eventId}`)
      .send({ title: 'Sector-reviewed symposium' })
      .expect(200);
    await sectorAgent.patch(`/api/sector/submissions/${submission._id}`)
      .send({ title: 'Sector-reviewed newsletter' })
      .expect(200);
    await sectorAgent.post(`/api/sector/submissions/${submission._id}/review`)
      .send({ action: 'VERIFY' })
      .expect(200);
    expect((await Submission.findById(submission._id)).submissionStatus)
      .toBe(SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL);

    await adminAgent.patch(`/api/admin/submissions/${submission._id}/review`)
      .send({
        newStatus: SUBMISSION_STATUSES.CHANGES_REQUESTED_BY_ADMIN,
        remarks: 'Please correct the sector summary.',
      })
      .expect(200);
    await sectorAgent.patch(`/api/sector/submissions/${submission._id}`)
      .send({ description: 'Admin-requested corrections are included.' })
      .expect(200);
    await sectorAgent.post(`/api/sector/submissions/${submission._id}/review`)
      .send({ action: 'START_REVIEW' })
      .expect(200);
    await sectorAgent.post(`/api/sector/submissions/${submission._id}/review`)
      .send({ action: 'VERIFY' })
      .expect(200);

    await adminAgent.patch(`/api/admin/submissions/${submission._id}/review`)
      .send({ newStatus: SUBMISSION_STATUSES.APPROVED })
      .expect(200);
    expect((await Submission.findById(submission._id)).submissionStatus)
      .toBe(SUBMISSION_STATUSES.APPROVED);
    await adminAgent.patch(`/api/admin/submissions/${submission._id}/review`)
      .send({ newStatus: SUBMISSION_STATUSES.PUBLISHED })
      .expect(200);
    expect((await Submission.findById(submission._id)).submissionStatus)
      .toBe(SUBMISSION_STATUSES.PUBLISHED);

    const versions = await adminAgent.get(`/api/admin/submissions/${submission._id}/versions`)
      .expect(200);
    expect(versions.body.data.versions[0].snapshot.title).toBe('Sector-reviewed newsletter');
    expect(versions.body.data.versions.some((version) =>
      version.snapshot.events?.some((event) => event.title === 'Sector-reviewed symposium'),
    )).toBe(true);
    expect(versions.body.data.versions.some((version) =>
      version.snapshot.title === 'Original newsletter')).toBe(true);
    const logs = await adminAgent.get(`/api/admin/submissions/${submission._id}/logs`)
      .expect(200);
    expect(logs.body.data.logs.map((log) => log.actorRole)).toEqual(
      expect.arrayContaining([ROLES.USER, ROLES.SECTOR_ADMIN, ROLES.ADMIN]),
    );
    await sectorAgent.post(`/api/sector/submissions/${submission._id}/review`)
      .send({ action: 'VERIFY' })
      .expect(400);
  });

  it('requires a reason to reject or request user changes', async () => {
    const submission = await createReadyDraft();
    await submitDraft(submission._id);
    await sectorAgent.post(`/api/sector/submissions/${submission._id}/review`)
      .send({ action: 'START_REVIEW' })
      .expect(200);
    await sectorAgent.post(`/api/sector/submissions/${submission._id}/review`)
      .send({ action: 'REJECT', remarks: ' ' })
      .expect(400);
    await sectorAgent.post(`/api/sector/submissions/${submission._id}/review`)
      .send({ action: 'REJECT', remarks: 'Outside the reporting scope.' })
      .expect(200);
    expect((await Submission.findById(submission._id)).submissionStatus)
      .toBe(SUBMISSION_STATUSES.REJECTED_BY_SECTOR_ADMIN);
  });
});
