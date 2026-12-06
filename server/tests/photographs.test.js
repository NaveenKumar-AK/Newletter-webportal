import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import request from 'supertest';
import sharp from 'sharp';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Submission } from '../models/Submission.js';
import { ACCOUNT_STATUSES, ROLES } from '../constants/submissionStatus.js';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import { inspectImageQuality } from '../services/imageQuality.service.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_photos';

function makeWords(count) {
  return Array.from({ length: count }, (_, i) => `captionword${i + 1}`).join(' ');
}

/**
 * Generates a real PNG or JPEG buffer of exact pixel dimensions and size >= minBytes
 * by filling pixel channels with deterministic pseudo-random noise so compression doesn't shrink below 1 MB.
 */
async function createSyntheticImage({
  width,
  height,
  format = 'png',
  density = undefined,
  noisy = true,
  randomNoise = false,
}) {
  const channels = 3;
  let raw;
  if (randomNoise) {
    raw = crypto.randomBytes(width * height * channels);
  } else {
    raw = Buffer.alloc(width * height * channels);
    if (noisy) {
      for (let i = 0; i < raw.length; i += 1) {
        raw[i] = (i * 131 + (i >> 3) * 17) & 0xff;
      }
    }
  }

  let pipeline = sharp(raw, { raw: { width, height, channels } });
  if (density) {
    pipeline = pipeline.withMetadata({ density });
  }

  if (format === 'jpeg') {
    return pipeline.jpeg({ quality: 98 }).toBuffer();
  }
  if (format === 'webp') {
    return pipeline.webp({ lossless: true }).toBuffer();
  }
  return pipeline.png({ compressionLevel: 0 }).toBuffer();
}

async function countStoredPhotos() {
  return mongoose.connection.db.collection('photographs.files').countDocuments();
}

async function hasStoredPhoto(fileId) {
  if (!mongoose.isValidObjectId(fileId)) return false;
  const doc = await mongoose.connection.db
    .collection('photographs.files')
    .findOne({ _id: new mongoose.Types.ObjectId(fileId) });
  return Boolean(doc);
}

describe('Module 09: Photograph Upload, Sharp Quality Validation & MongoDB GridFS Lifecycle', () => {
  const app = createApp({ rateLimiter: null });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'module-09-photographs-test-secret-32-chars';
    await connectDatabase(TEST_MONGO_URI);
    await User.syncIndexes();
    await Submission.syncIndexes();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Submission.deleteMany({}),
      mongoose.connection.db.collection('photographs.files').deleteMany({}),
      mongoose.connection.db.collection('photographs.chunks').deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });

  async function setupOwnerAndSubmission(email = 'photos.cse@tce.edu') {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({
      departmentUnitName: 'CSE',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Anand',
      designation: 'Professor',
      officialEmail: email,
      password: 'StrongPassword#2026',
      confirmPassword: 'StrongPassword#2026',
    });
    const draft = await agent.post('/api/submissions').send({
      yearAtAGlance: makeWords(55),
    });
    return { agent, submissionId: draft.body.data.submission._id };
  }

  async function setupAdminAgent() {
    const password = 'AdminPassword#2026';
    const passwordHash = await bcrypt.hash(password, 10);
    await User.create({
      departmentUnitName: 'Editorial Office',
      designatedCategory: DESIGNATED_PERSONS[0],
      inChargeName: 'Chief Editor',
      designation: 'Editor',
      officialEmail: 'editor.photos@tce.edu',
      passwordHash,
      role: ROLES.ADMIN,
      accountStatus: ACCOUNT_STATUSES.ACTIVE,
    });
    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/login').send({
      officialEmail: 'editor.photos@tce.edu',
      password,
    });
    return adminAgent;
  }

  it('validates real 2000x1500 and portrait 1500x2000 images, DPI metadata, and sharpness via Sharp', async () => {
    const landscape300 = await createSyntheticImage({
      width: 2000,
      height: 1500,
      format: 'jpeg',
      density: 300,
    });
    expect(landscape300.length).toBeGreaterThanOrEqual(1024 * 1024);

    const landscapeResult = await inspectImageQuality(landscape300, 'convocation.jpg');
    expect(landscapeResult.valid).toBe(true);
    expect(landscapeResult.status).toBe('PASS');
    expect(landscapeResult.metadata.width).toBe(2000);
    expect(landscapeResult.metadata.height).toBe(1500);
    expect(landscapeResult.metadata.dpiMetadata.xDpi).toBe(300);
    expect(landscapeResult.checks.some((c) => c.message.includes('minimum resolution requirement'))).toBe(
      true,
    );

    const portraitNoDpi = await createSyntheticImage({
      width: 1500,
      height: 2000,
      format: 'png',
    });
    const portraitResult = await inspectImageQuality(portraitNoDpi, 'portrait.png');
    expect(portraitResult.valid).toBe(true);
    expect(portraitResult.status).toBe('WARNING');
    expect(portraitResult.warnings.some((w) => w.includes('DPI metadata is missing'))).toBe(true);

    const lowDpiJpeg = await createSyntheticImage({
      width: 1500,
      height: 2000,
      format: 'jpeg',
      density: 72,
    });
    const lowDpiResult = await inspectImageQuality(lowDpiJpeg, 'lowdpi.jpg');
    expect(lowDpiResult.valid).toBe(true);
    expect(lowDpiResult.status).toBe('WARNING');
    expect(lowDpiResult.warnings.some((w) => w.includes('below 300 DPI'))).toBe(true);
  }, 20000);

  it('rejects low-resolution, undersized, oversized, corrupted, and spoofed-format files before MongoDB storage', async () => {
    const { agent, submissionId } = await setupOwnerAndSubmission();

    const baseFields = {
      date: '2026-03-20',
      title: 'Annual Tech Day',
      venue: 'Auditorium',
      namesAndDesignations: 'Dr. Anand, HoD',
      significance: 'Keynote session',
      caption: makeWords(25),
    };

    // 1. Undersized (<1 MB)
    const tinyPng = await createSyntheticImage({
      width: 2000,
      height: 1500,
      format: 'jpeg',
      noisy: false,
    });
    expect(tinyPng.length).toBeLessThan(1024 * 1024);
    const tinyRes = await agent
      .post(`/api/photographs/${submissionId}/upload`)
      .field(baseFields)
      .attach('photos', tinyPng, { filename: 'tiny.jpg', contentType: 'image/jpeg' });
    expect(tinyRes.status).toBe(400);
    expect(tinyRes.body.message).toMatch(/between 1 MB and 10 MB/i);

    // 2. Low resolution (1200x900, >1 MB)
    const lowResPng = await createSyntheticImage({
      width: 1200,
      height: 900,
      format: 'png',
      noisy: true,
    });
    expect(lowResPng.length).toBeGreaterThanOrEqual(1024 * 1024);
    const lowRes = await agent
      .post(`/api/photographs/${submissionId}/upload`)
      .field(baseFields)
      .attach('photos', lowResPng, { filename: 'lowres.png', contentType: 'image/png' });
    expect(lowRes.status).toBe(400);
    expect(lowRes.body.message).toMatch(/below the required 2000 × 1500/i);

    // 3. Corrupted image bytes (>1 MB)
    const corruptBuffer = Buffer.alloc(1.2 * 1024 * 1024, 0xaa);
    const corruptRes = await agent
      .post(`/api/photographs/${submissionId}/upload`)
      .field(baseFields)
      .attach('photos', corruptBuffer, { filename: 'corrupt.jpg', contentType: 'image/jpeg' });
    expect(corruptRes.status).toBe(400);
    expect(corruptRes.body.message).toMatch(/corrupted or unreadable/i);

    // 4. Unsupported format (WebP renamed to .jpg, >1 MB)
    const webpBuffer = await createSyntheticImage({
      width: 2000,
      height: 1500,
      format: 'webp',
      randomNoise: true,
    });
    expect(webpBuffer.length).toBeGreaterThanOrEqual(1024 * 1024);
    const spoofedRes = await agent
      .post(`/api/photographs/${submissionId}/upload`)
      .field(baseFields)
      .attach('photos', webpBuffer, { filename: 'spoofed.jpg', contentType: 'image/jpeg' });
    expect(spoofedRes.status).toBe(400);
    expect(spoofedRes.body.message).toMatch(/Unsupported image format/i);

    // 5. Oversized (>10 MB)
    const oversizedBuffer = Buffer.alloc(10 * 1024 * 1024 + 512, 0xff);
    const oversizedRes = await agent
      .post(`/api/photographs/${submissionId}/upload`)
      .field(baseFields)
      .attach('photos', oversizedBuffer, { filename: 'huge.jpg', contentType: 'image/jpeg' });
    expect(oversizedRes.status).toBe(400);
    expect(oversizedRes.body.message).toMatch(/between 1 MB and 10 MB/i);

    // None of the rejected attempts should touch MongoDB GridFS
    expect(await countStoredPhotos()).toBe(0);
  }, 30000);

  it('uploads up to 2 valid photos to MongoDB GridFS, enforces access control, replaces/deletes assets, and rolls back on DB failure', async () => {
    const { agent, submissionId } = await setupOwnerAndSubmission();
    const { agent: otherAgent } = await setupOwnerAndSubmission('other.cse@tce.edu');
    const adminAgent = await setupAdminAgent();
    const validJpg1 = await createSyntheticImage({
      width: 2000,
      height: 1500,
      format: 'jpeg',
      density: 300,
    });
    const validJpg2 = await createSyntheticImage({
      width: 1500,
      height: 2000,
      format: 'jpeg',
      density: 300,
    });

    // Rejects invalid 15-word caption before uploading
    const badCaption = await agent
      .post(`/api/photographs/${submissionId}/upload`)
      .field({
        date: '2026-03-20',
        title: 'Convocation',
        venue: 'Hall',
        namesAndDesignations: 'Principal',
        significance: 'Medals',
        caption: makeWords(15),
      })
      .attach('photos', validJpg1, { filename: 'photo1.jpg', contentType: 'image/jpeg' });
    expect(badCaption.status).toBe(400);
    expect(badCaption.body.message).toMatch(/20–40 words/i);
    expect(await countStoredPhotos()).toBe(0);

    // Rejects 3 photos
    const threePhotos = await agent
      .post(`/api/photographs/${submissionId}/upload`)
      .field({
        date: '2026-03-20',
        title: 'Convocation',
        venue: 'Hall',
        namesAndDesignations: 'Principal',
        significance: 'Medals',
        caption: makeWords(25),
      })
      .attach('photos', validJpg1, { filename: 'p1.jpg', contentType: 'image/jpeg' })
      .attach('photos', validJpg2, { filename: 'p2.jpg', contentType: 'image/jpeg' })
      .attach('photos', validJpg1, { filename: 'p3.jpg', contentType: 'image/jpeg' });
    expect(threePhotos.status).toBe(400);

    // Uploads 2 valid photos cleanly to MongoDB GridFS
    const uploadRes = await agent
      .post(`/api/photographs/${submissionId}/upload`)
      .field({
        date: '2026-03-20',
        title: 'Convocation Ceremony',
        venue: 'Main Auditorium',
        namesAndDesignations: 'Dr. Anand, HoD',
        significance: 'Annual awards',
        caption: makeWords(25),
      })
      .attach('photos', validJpg1, { filename: 'p1.jpg', contentType: 'image/jpeg' })
      .attach('photos', validJpg2, { filename: 'p2.jpg', contentType: 'image/jpeg' });

    expect(uploadRes.status).toBe(201);
    const entry = uploadRes.body.data.item;
    expect(entry.publicId).toBeTruthy();
    expect(entry.originalFileUrl).toBe(`/api/photographs/file/${entry.publicId}`);
    expect(entry.additionalOriginalFiles).toHaveLength(1);
    expect(await countStoredPhotos()).toBe(2);
    expect(await hasStoredPhoto(entry.publicId)).toBe(true);
    expect(await hasStoredPhoto(entry.additionalOriginalFiles[0].publicId)).toBe(true);

    // Streams exact original image bytes for owner and ADMIN, blocks other USER (IDOR)
    const ownerImgRes = await agent.get(entry.originalFileUrl);
    expect(ownerImgRes.status).toBe(200);
    expect(ownerImgRes.headers['content-type']).toBe('image/jpeg');
    expect(Buffer.compare(ownerImgRes.body, validJpg1)).toBe(0);

    const adminImgRes = await adminAgent.get(`${entry.originalFileUrl}?download=1`);
    expect(adminImgRes.status).toBe(200);
    expect(adminImgRes.headers['content-disposition']).toMatch(/^attachment;/);
    expect(Buffer.compare(adminImgRes.body, validJpg1)).toBe(0);

    const otherImgRes = await otherAgent.get(entry.originalFileUrl);
    expect(otherImgRes.status).toBe(403);

    // Replace primary photo -> deletes old primary GridFS file
    const oldPrimaryId = entry.publicId;
    const replaceRes = await agent
      .patch(`/api/photographs/${submissionId}/${entry._id}/upload`)
      .field({ replaceSlot: '0' })
      .attach('photos', validJpg1, { filename: 'replacement.jpg', contentType: 'image/jpeg' });

    expect(replaceRes.status).toBe(200);
    expect(await hasStoredPhoto(oldPrimaryId)).toBe(false);
    expect(await countStoredPhotos()).toBe(2);

    // Delete entry -> deletes both remaining GridFS assets
    const updatedEntry = replaceRes.body.data.item;
    const delRes = await agent.delete(`/api/photographs/${submissionId}/${entry._id}`);
    expect(delRes.status).toBe(200);
    expect(await hasStoredPhoto(updatedEntry.publicId)).toBe(false);
    expect(await hasStoredPhoto(updatedEntry.additionalOriginalFiles[0].publicId)).toBe(false);
    expect(await countStoredPhotos()).toBe(0);

    // DB failure rollback cleanup test
    const saveSpy = vi
      .spyOn(Submission.prototype, 'save')
      .mockRejectedValueOnce(new Error('Simulated DB write error'));

    const rollbackRes = await agent
      .post(`/api/photographs/${submissionId}/upload`)
      .field({
        date: '2026-03-20',
        title: 'Rollback Test',
        venue: 'Hall',
        namesAndDesignations: 'Dean',
        significance: 'Testing rollback',
        caption: makeWords(22),
      })
      .attach('photos', validJpg1, { filename: 'rollback.jpg', contentType: 'image/jpeg' });

    saveSpy.mockRestore();
    expect(rollbackRes.status).toBe(500);
    expect(await countStoredPhotos()).toBe(0);
  }, 30000);
});
