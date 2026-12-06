import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase, getDatabaseStatus } from '../config/db.js';
import { User } from '../models/User.js';
import { Submission, DOCX_MIME, EXCEL_MIMES } from '../models/Submission.js';
import { Event } from '../models/Event.js';
import { Achievement } from '../models/Achievement.js';
import { Photograph } from '../models/Photograph.js';
import { ReviewLog } from '../models/ReviewLog.js';
import { ROLES, SUBMISSION_STATUSES } from '../constants/submissionStatus.js';
import {
  assertValidStatusTransition,
  canTransitionStatus,
} from '../services/submissionWorkflow.service.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_models';

function makeWords(count) {
  return Array.from({ length: count }, (_, i) => `word${i + 1}`).join(' ');
}

describe('Module 02: MongoDB Models, Relationships & Workflow Transitions', () => {
  beforeAll(async () => {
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

  it('connects to MongoDB and reports connected readiness status', () => {
    const status = getDatabaseStatus();
    expect(status.connected).toBe(true);
    expect(status.state).toBe('connected');
  });

  it('enforces User required fields, email uniqueness, passwordHash hiding, and immutable role', async () => {
    const user = await User.create({
      departmentUnitName: 'Computer Science and Engineering',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Kavitha',
      designation: 'Professor',
      officialEmail: 'HOD.CSE@TCE.EDU',
      passwordHash: '$2b$12$examplehashedpasswordvalue1234567890',
    });

    expect(user.officialEmail).toBe('hod.cse@tce.edu');
    expect(user.role).toBe(ROLES.USER);
    expect(user.toJSON().passwordHash).toBeUndefined();

    // Default query hides passwordHash
    const fetched = await User.findById(user._id);
    expect(fetched.passwordHash).toBeUndefined();

    // Unique officialEmail enforcement
    await expect(
      User.create({
        departmentUnitName: 'CSE Duplicate',
        designatedCategory: 'Dean Academics',
        inChargeName: 'Another Rep',
        designation: 'Assistant Professor',
        officialEmail: 'hod.cse@tce.edu',
        passwordHash: '$2b$12$examplehashedpasswordvalue1234567890',
      }),
    ).rejects.toMatchObject({ code: 11000 });

    // Role immutability prevents USER -> ADMIN mutation
    fetched.role = ROLES.ADMIN;
    await fetched.save();
    const afterSave = await User.findById(user._id);
    expect(afterSave.role).toBe(ROLES.USER);
  });

  it('validates Submission ownership, multiple submissions, Year at a Glance word bounds, and subdocuments', async () => {
    const owner = await User.create({
      departmentUnitName: 'Information Technology',
      designatedCategory: 'Dean R & D',
      inChargeName: 'Dr. Arjun',
      designation: 'Associate Professor',
      officialEmail: 'it.rep@tce.edu',
      passwordHash: '$2b$12$examplehashedpasswordvalue1234567890',
    });

    const draftOne = await Submission.create({
      userId: owner._id,
      departmentUnit: owner.departmentUnitName,
      designatedCategory: owner.designatedCategory,
      yearAtAGlance: 'Short draft notes',
      submissionStatus: SUBMISSION_STATUSES.DRAFT,
    });

    const draftTwo = await Submission.create({
      userId: owner._id,
      departmentUnit: owner.departmentUnitName,
      designatedCategory: owner.designatedCategory,
      yearAtAGlance: makeWords(55),
      submissionStatus: SUBMISSION_STATUSES.SUBMITTED,
      wordDocument: {
        originalFileName: 'it-annual-report.docx',
        fileUrl: 'https://res.cloudinary.com/demo/raw/upload/it-annual-report.docx',
        publicId: 'tce/docs/it-annual-report',
        mimeType: DOCX_MIME,
        fileSize: 204800,
      },
      supportingData: {
        originalFileName: 'it-stats-2026.xlsx',
        fileUrl: 'https://res.cloudinary.com/demo/raw/upload/it-stats-2026.xlsx',
        publicId: 'tce/stats/it-stats-2026',
        mimeType: EXCEL_MIMES[0],
        fileSize: 102400,
        reportingPeriod: 'Jan 2026 - Dec 2026',
        units: 'Count / Lakhs INR',
        verifiedSource: 'IQAC & Dept Register',
      },
    });

    expect(draftOne._id).toBeDefined();
    expect(draftTwo.userId.toString()).toBe(owner._id.toString());

    // Reject SUBMITTED submission with <50 words
    await expect(
      Submission.create({
        userId: owner._id,
        departmentUnit: owner.departmentUnitName,
        designatedCategory: owner.designatedCategory,
        yearAtAGlance: makeWords(49),
        submissionStatus: SUBMISSION_STATUSES.SUBMITTED,
      }),
    ).rejects.toThrow(/50 and 70 words/);

    // Reject SUBMITTED submission with >70 words
    await expect(
      Submission.create({
        userId: owner._id,
        departmentUnit: owner.departmentUnitName,
        designatedCategory: owner.designatedCategory,
        yearAtAGlance: makeWords(71),
        submissionStatus: SUBMISSION_STATUSES.SUBMITTED,
      }),
    ).rejects.toThrow(/50 and 70 words/);
  });

  it('validates Event, Achievement, and Photograph constraints including dimensions, size, caption, and max 2 files', async () => {
    const invalidEvent = new Event({ title: 'Missing required fields' });
    await expect(invalidEvent.validate()).rejects.toBeTruthy();

    const invalidAchievement = new Achievement({ achievementTitle: 'Missing fields' });
    await expect(invalidAchievement.validate()).rejects.toBeTruthy();

    const validPhotoPayload = {
      date: new Date('2026-03-10'),
      title: 'Annual Convocation Ceremony',
      venue: 'TCE Main Auditorium',
      namesAndDesignations: 'Dr. M. Palaninatharaja, Principal',
      significance: 'Graduating cohort honours and academic awards presentation',
      caption: makeWords(25),
      originalFileUrl: 'https://res.cloudinary.com/demo/image/upload/convocation.jpg',
      publicId: 'tce/photos/convocation',
      fileSize: 2 * 1024 * 1024,
      mimeType: 'image/jpeg',
      width: 2400,
      height: 1800,
    };

    const validPhoto = new Photograph(validPhotoPayload);
    await expect(validPhoto.validate()).resolves.toBeUndefined();

    // Portrait dimensions 1500x2000 also valid
    const portraitPhoto = new Photograph({ ...validPhotoPayload, width: 1500, height: 2000 });
    await expect(portraitPhoto.validate()).resolves.toBeUndefined();

    // Undersized image rejected
    const smallPhoto = new Photograph({ ...validPhotoPayload, width: 1280, height: 720 });
    await expect(smallPhoto.validate()).rejects.toThrow(/2000 x 1500/);

    // Caption <20 words rejected
    const shortCaptionPhoto = new Photograph({ ...validPhotoPayload, caption: makeWords(15) });
    await expect(shortCaptionPhoto.validate()).rejects.toThrow(/20 and 40 words/);

    // More than 2 original photos per entry rejected
    const threePhotos = new Photograph({
      ...validPhotoPayload,
      additionalOriginalFiles: [
        {
          originalFileUrl: 'https://res.cloudinary.com/demo/image/upload/p2.jpg',
          publicId: 'p2',
          fileSize: 2 * 1024 * 1024,
          mimeType: 'image/jpeg',
          width: 2000,
          height: 1500,
        },
        {
          originalFileUrl: 'https://res.cloudinary.com/demo/image/upload/p3.jpg',
          publicId: 'p3',
          fileSize: 2 * 1024 * 1024,
          mimeType: 'image/jpeg',
          width: 2000,
          height: 1500,
        },
      ],
    });
    await expect(threePhotos.validate()).rejects.toThrow(/Maximum two original photographs/);
  });

  it('creates immutable ReviewLog entries linked to Submission and Admin and validates status transitions', async () => {
    const user = await User.create({
      departmentUnitName: 'ECE',
      designatedCategory: 'Dean CD',
      inChargeName: 'Dr. Priya',
      designation: 'Professor',
      officialEmail: 'ece@tce.edu',
      passwordHash: '$2b$12$examplehashedpasswordvalue1234567890',
    });

    const admin = await User.create({
      departmentUnitName: 'Editorial Office',
      designatedCategory: 'Registrar',
      inChargeName: 'Chief Editor',
      designation: 'Registrar',
      officialEmail: 'admin.editor@tce.edu',
      passwordHash: '$2b$12$examplehashedpasswordvalue1234567890',
      role: ROLES.ADMIN,
    });

    const submission = await Submission.create({
      userId: user._id,
      departmentUnit: user.departmentUnitName,
      designatedCategory: user.designatedCategory,
      yearAtAGlance: makeWords(60),
      submissionStatus: SUBMISSION_STATUSES.SUBMITTED,
    });

    // Reject CHANGES_REQUESTED without remarks
    await expect(
      ReviewLog.create({
        submissionId: submission._id,
        adminId: admin._id,
        previousStatus: SUBMISSION_STATUSES.SUBMITTED,
        newStatus: SUBMISSION_STATUSES.CHANGES_REQUESTED,
        remarks: '',
      }),
    ).rejects.toThrow(/Remarks are required/);

    const log = await ReviewLog.create({
      submissionId: submission._id,
      adminId: admin._id,
      previousStatus: SUBMISSION_STATUSES.SUBMITTED,
      newStatus: SUBMISSION_STATUSES.CHANGES_REQUESTED,
      remarks: 'Please expand the Year at a Glance to mention NAAC outcomes.',
    });

    const populated = await ReviewLog.findById(log._id)
      .populate('submissionId', 'departmentUnit')
      .populate('adminId', 'role officialEmail');

    expect(populated.submissionId.departmentUnit).toBe('ECE');
    expect(populated.adminId.role).toBe(ROLES.ADMIN);

    // Immutability check
    await expect(
      ReviewLog.updateOne({ _id: log._id }, { $set: { remarks: 'Tampered' } }),
    ).rejects.toThrow(/immutable/);

    // Workflow transition matrix assertions
    expect(
      canTransitionStatus(SUBMISSION_STATUSES.DRAFT, SUBMISSION_STATUSES.SUBMITTED, ROLES.USER),
    ).toBe(true);
    expect(
      canTransitionStatus(SUBMISSION_STATUSES.DRAFT, SUBMISSION_STATUSES.APPROVED, ROLES.ADMIN),
    ).toBe(false);
    expect(() =>
      assertValidStatusTransition(
        SUBMISSION_STATUSES.SUBMITTED,
        SUBMISSION_STATUSES.APPROVED,
        ROLES.USER,
      ),
    ).toThrow(/not permitted/);
  });
});
