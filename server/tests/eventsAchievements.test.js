import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import sharp from 'sharp';
import JSZip from 'jszip';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Submission, DOCX_MIME, EXCEL_MIMES } from '../models/Submission.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI ||
  'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_events_achievements';

function makeWords(count) {
  return Array.from({ length: count }, (_, i) => `word${i + 1}`).join(' ');
}

async function createValidJpeg() {
  const width = 2000;
  const height = 1500;
  const raw = Buffer.alloc(width * height * 3);
  for (let i = 0; i < raw.length; i += 1) {
    raw[i] = (i * 131 + (i >> 3) * 17) & 0xff;
  }
  return sharp(raw, { raw: { width, height, channels: 3 } })
    .withMetadata({ density: 300 })
    .jpeg({ quality: 98 })
    .toBuffer();
}

async function createSyntheticDocx() {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>');
  zip.file('word/document.xml', '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Report</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>');
  zip.file('docProps/app.xml', '<?xml version="1.0" encoding="UTF-8"?><Properties><Pages>1</Pages></Properties>');
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function createSyntheticXlsx() {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>');
  zip.file('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"></workbook>');
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('Module 08: Events, Achievements & Nested Attachments CRUD, Validation & Ownership', () => {
  const app = createApp({ rateLimiter: null });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'module-08-events-achievements-secret-32-chars';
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
      mongoose.connection.db.collection('documents.files').deleteMany({}),
      mongoose.connection.db.collection('documents.chunks').deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });

  async function setupOwnerAndDraft(email = 'mech@tce.edu') {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({
      departmentUnitName: 'Mechanical Engineering',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Sundar',
      designation: 'Professor',
      officialEmail: email,
      password: 'StrongPassword#2026',
      confirmPassword: 'StrongPassword#2026',
    });
    const draftRes = await agent.post('/api/submissions').send({});
    return { agent, submissionId: draftRes.body.data.submission._id };
  }

  it('validates, creates, updates, and deletes multiple events while blocking invalid dates and IDOR', async () => {
    const { agent, submissionId } = await setupOwnerAndDraft('events.owner@tce.edu');
    const { agent: otherAgent } = await setupOwnerAndDraft('events.other@tce.edu');

    // Blank / invalid date rejected
    const invalidDateRes = await agent.post(`/api/events/${submissionId}`).send({
      date: '',
      title: 'Symposium',
      venue: 'Main Hall',
      organisingInstitution: 'TCE',
      keyPersons: 'Dr. Rao',
      designations: 'Director',
      participantsBeneficiaries: '100 Students',
      outcome: 'Great outcome',
    });
    expect(invalidDateRes.status).toBe(400);

    // Add 2 events
    const ev1 = await agent.post(`/api/events/${submissionId}`).send({
      date: '2026-03-15',
      title: 'Robotics Workshop',
      venue: 'Mech Block',
      organisingInstitution: 'TCE Mech',
      keyPersons: 'Dr. Balaji',
      designations: 'Scientist, DRDO',
      participantsBeneficiaries: '120 Students',
      outcome: 'Hands-on autonomous rover prototypes built.',
    });
    expect(ev1.status).toBe(201);

    const ev2 = await agent.post(`/api/events/${submissionId}`).send({
      date: '2026-04-20',
      title: 'CAD Design Expo',
      venue: 'TCE Auditorium',
      organisingInstitution: 'TCE Mech',
      keyPersons: 'Mr. Karthik',
      designations: 'Lead Engineer, TVS',
      participantsBeneficiaries: '90 Students',
      outcome: 'Industry evaluation of student CAD models.',
    });
    expect(ev2.status).toBe(201);

    const event1Id = ev1.body.data.item._id;

    // IDOR attempt by another unit blocked
    const idorPatch = await otherAgent
      .patch(`/api/events/${submissionId}/${event1Id}`)
      .send({ title: 'Tampered' });
    expect(idorPatch.status).toBe(403);

    // Owner updates event 1
    const patchRes = await agent
      .patch(`/api/events/${submissionId}/${event1Id}`)
      .send({ title: 'Advanced Robotics Workshop' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.item.title).toBe('Advanced Robotics Workshop');

    // Owner deletes event 2
    const delRes = await agent.delete(`/api/events/${submissionId}/${ev2.body.data.item._id}`);
    expect(delRes.status).toBe(200);

    const subRes = await agent.get(`/api/submissions/${submissionId}`);
    expect(subRes.body.data.submission.events).toHaveLength(1);
    expect(subRes.body.data.submission.events[0].title).toBe('Advanced Robotics Workshop');
  });

  it('creates achievements with only required fields (no compulsory rank/prize/place) and supports optional fields', async () => {
    const { agent, submissionId } = await setupOwnerAndDraft('ach.owner@tce.edu');

    // Blank required fields rejected
    const blankRes = await agent.post(`/api/achievements/${submissionId}`).send({
      achievementTitle: '',
      reportingPeriod: 'Jan 2026 – Mar 2026',
    });
    expect(blankRes.status).toBe(400);

    // Participation / institutional activity without rank, prize, or place succeeds
    const ach1 = await agent.post(`/api/achievements/${submissionId}`).send({
      achievementTitle: 'National FDP Participation on Renewable Grids',
      reportingPeriod: 'Jan 2026 – Mar 2026',
      description: 'Twelve faculty members completed a 5-day national FDP.',
      achievementCategory: 'Participation / Workshop / Training',
      facultyParticipated: '12',
    });
    expect(ach1.status).toBe(201);
    expect(ach1.body.data.item.rankPosition).toBe('');
    expect(ach1.body.data.item.place).toBe('');

    const ach2 = await agent.post(`/api/achievements/${submissionId}`).send({
      achievementTitle: 'SAE Baja National Finalist',
      date: '2026-06-12',
      description: 'Completed endurance and dynamic vehicle tests.',
      awardingInstitution: 'SAE International',
      rankPosition: 'Top 5 National',
      place: 'Indore',
    });
    expect(ach2.status).toBe(201);

    const ach1Id = ach1.body.data.item._id;
    const updRes = await agent
      .patch(`/api/achievements/${submissionId}/${ach1Id}`)
      .send({ studentsParticipated: '45' });
    expect(updRes.status).toBe(200);
    expect(updRes.body.data.item.studentsParticipated).toBe('45');

    const delRes = await agent.delete(
      `/api/achievements/${submissionId}/${ach2.body.data.item._id}`,
    );
    expect(delRes.status).toBe(200);

    const subRes = await agent.get(`/api/submissions/${submissionId}`);
    expect(subRes.body.data.submission.achievements).toHaveLength(1);
  });

  it('stores event & achievement photographs, documents, and optional charts separately and cascade-cleans GridFS on removal', async () => {
    const { agent, submissionId } = await setupOwnerAndDraft('nested.owner@tce.edu');

    const evRes = await agent.post(`/api/events/${submissionId}`).send({
      date: '2026-05-10',
      title: 'Annual Tech Symposium',
      venue: 'Auditorium',
      organisingInstitution: 'TCE',
      keyPersons: 'Dr. Ramesh',
      designations: 'Dean',
      participantsBeneficiaries: '200 Students',
      outcome: 'Successful technical exchange.',
    });
    const eventId = evRes.body.data.item._id;

    const achRes = await agent.post(`/api/achievements/${submissionId}`).send({
      achievementTitle: 'Student Outreach Programme',
      reportingPeriod: 'May 2026',
      description: 'Students conducted rural STEM workshops.',
    });
    const achId = achRes.body.data.item._id;

    const validJpg = await createValidJpeg();
    const validDocx = await createSyntheticDocx();
    const validXlsx = await createSyntheticXlsx();

    // Event photograph requires only title + original photograph upload
    const evPhotoRes = await agent
      .post(`/api/events/${submissionId}/${eventId}/photographs/upload`)
      .field({ title: 'Keynote Session' })
      .attach('photos', validJpg, { filename: 'event.jpg', contentType: 'image/jpeg' });
    expect(evPhotoRes.status).toBe(201);

    // Event document
    const evDocRes = await agent
      .post(`/api/events/${submissionId}/${eventId}/documents`)
      .field({ title: 'Event Summary' })
      .attach('file', validDocx, { filename: 'event.docx', contentType: DOCX_MIME });
    expect(evDocRes.status).toBe(201);

    // Event optional chart (without units or legend, and without file)
    const evChartRes = await agent
      .post(`/api/events/${submissionId}/${eventId}/charts`)
      .field({
        chartType: 'Bar Chart',
        chartTitle: 'Attendance by Year',
        reportingPeriod: 'May 2026',
      });
    expect(evChartRes.status).toBe(201);

    // Achievement photograph requires full metadata + 20-40 word caption
    const achPhotoRes = await agent
      .post(`/api/achievements/${submissionId}/${achId}/photographs/upload`)
      .field({
        date: '2026-05-15',
        title: 'STEM Outreach Team',
        venue: 'Government School',
        namesAndDesignations: 'Student Volunteers, CSE',
        significance: 'Community outreach',
        caption: makeWords(25),
      })
      .attach('photos', validJpg, { filename: 'ach.jpg', contentType: 'image/jpeg' });
    expect(achPhotoRes.status).toBe(201);

    // Achievement optional chart with Excel file
    const achChartRes = await agent
      .post(`/api/achievements/${submissionId}/${achId}/charts`)
      .field({
        chartType: 'Pie / Doughnut Chart',
        chartCategory: 'Student participation',
        chartTitle: 'School Participation Share',
      })
      .attach('file', validXlsx, { filename: 'outreach.xlsx', contentType: EXCEL_MIMES[0] });
    expect(achChartRes.status).toBe(201);

    // Cross-association impossible: trying to attach to achievement ID via events route -> 404
    const crossRes = await agent
      .post(`/api/events/${submissionId}/${achId}/documents`)
      .attach('file', validDocx, { filename: 'cross.docx', contentType: DOCX_MIME });
    expect(crossRes.status).toBe(404);

    // Verify GridFS files exist before deletion
    expect(await mongoose.connection.db.collection('photographs.files').countDocuments()).toBe(2);
    expect(await mongoose.connection.db.collection('documents.files').countDocuments()).toBe(2);

    // Delete event -> removes event photo & event doc, leaves achievement assets intact
    await agent.delete(`/api/events/${submissionId}/${eventId}`).expect(200);
    expect(await mongoose.connection.db.collection('photographs.files').countDocuments()).toBe(1);
    expect(await mongoose.connection.db.collection('documents.files').countDocuments()).toBe(1);

    // Delete achievement -> removes remaining photo & chart Excel file
    await agent.delete(`/api/achievements/${submissionId}/${achId}`).expect(200);
    expect(await mongoose.connection.db.collection('photographs.files').countDocuments()).toBe(0);
    expect(await mongoose.connection.db.collection('documents.files').countDocuments()).toBe(0);
  }, 30000);
});
