import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Submission } from '../models/Submission.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI ||
  'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_events_achievements';

describe('Module 08: Events & Achievements CRUD, Validation & Ownership', () => {
  const app = createApp({ rateLimiter: null });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'module-08-events-achievements-secret-32-chars';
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

  it('validates, creates, updates, and deletes multiple achievements', async () => {
    const { agent, submissionId } = await setupOwnerAndDraft('ach.owner@tce.edu');

    // Blank required fields rejected
    const blankRes = await agent.post(`/api/achievements/${submissionId}`).send({
      achievementTitle: '',
      date: '2026-05-01',
    });
    expect(blankRes.status).toBe(400);

    const ach1 = await agent.post(`/api/achievements/${submissionId}`).send({
      achievementTitle: 'Best Research Paper Award',
      date: '2026-05-01',
      recipientName: 'Dr. S. Kumar',
      designation: 'Associate Professor',
      awardingInstitution: 'ASME India',
      rankPrize: 'First Prize',
      place: 'Bengaluru',
      description: 'Awarded for thermal optimization research.',
    });
    expect(ach1.status).toBe(201);

    const ach2 = await agent.post(`/api/achievements/${submissionId}`).send({
      achievementTitle: 'SAE Baja National Finalist',
      date: '2026-06-12',
      recipientName: 'TCE Racing Team',
      designation: 'UG Mechanical Cohort',
      awardingInstitution: 'SAE International',
      rankPrize: 'Top 5 National',
      place: 'Indore',
      description: 'Completed endurance and dynamic vehicle tests.',
    });
    expect(ach2.status).toBe(201);

    const ach1Id = ach1.body.data.item._id;
    const updRes = await agent
      .patch(`/api/achievements/${submissionId}/${ach1Id}`)
      .send({ rankPrize: 'Gold Medal & First Prize' });
    expect(updRes.status).toBe(200);
    expect(updRes.body.data.item.rankPrize).toBe('Gold Medal & First Prize');

    const delRes = await agent.delete(
      `/api/achievements/${submissionId}/${ach2.body.data.item._id}`,
    );
    expect(delRes.status).toBe(200);

    const subRes = await agent.get(`/api/submissions/${submissionId}`);
    expect(subRes.body.data.submission.achievements).toHaveLength(1);
  });
});
