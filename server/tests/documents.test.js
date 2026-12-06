import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import JSZip from 'jszip';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { Submission, DOCX_MIME, EXCEL_MIMES } from '../models/Submission.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/tce_newsletter_2026_test_documents';

async function countStoredDocuments() {
  return mongoose.connection.db.collection('documents.files').countDocuments();
}

async function hasStoredDocument(fileId) {
  if (!mongoose.isValidObjectId(fileId)) return false;
  const doc = await mongoose.connection.db
    .collection('documents.files')
    .findOne({ _id: new mongoose.Types.ObjectId(fileId) });
  return Boolean(doc);
}

function binaryParser(res, callback) {
  res.setEncoding('binary');
  res.data = '';
  res.on('data', (chunk) => {
    res.data += chunk;
  });
  res.on('end', () => {
    callback(null, Buffer.from(res.data, 'binary'));
  });
}

async function createSyntheticDocx({ pages = 1, widthTwips = 11906, heightTwips = 16838 } = {}) {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>',
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>TCE Unit Report 2026</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="${widthTwips}" w:h="${heightTwips}"/></w:sectPr></w:body></w:document>`,
  );
  if (pages !== null) {
    zip.file(
      'docProps/app.xml',
      `<?xml version="1.0" encoding="UTF-8"?><Properties><Pages>${pages}</Pages></Properties>`,
    );
  }
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function createSyntheticXlsx() {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>',
  );
  zip.file(
    'xl/workbook.xml',
    '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"></workbook>',
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('Module 10: Word Document, Supporting Data, Statistics & Chart Data Uploads', () => {
  const app = createApp({ rateLimiter: null });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'module-10-documents-test-secret-32-chars';
    await connectDatabase(TEST_MONGO_URI);
    await User.syncIndexes();
    await Submission.syncIndexes();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Submission.deleteMany({}),
      mongoose.connection.db.collection('documents.files').deleteMany({}),
      mongoose.connection.db.collection('documents.chunks').deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });

  async function setupOwner(email = 'docs@tce.edu') {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({
      departmentUnitName: 'ECE',
      designatedCategory: 'Dean Academics',
      inChargeName: 'Dr. Priya',
      designation: 'Professor',
      officialEmail: email,
      password: 'StrongPassword#2026',
      confirmPassword: 'StrongPassword#2026',
    });
    const draft = await agent.post('/api/submissions').send({});
    return { agent, submissionId: draft.body.data.submission._id };
  }

  it('validates, uploads, replaces, downloads, and removes .docx Word documents with A4 inspection & IDOR protection', async () => {
    const { agent, submissionId } = await setupOwner('docx.owner@tce.edu');
    const { agent: otherAgent } = await setupOwner('docx.other@tce.edu');

    // Invalid plain text renamed to .docx is rejected before MongoDB GridFS
    const fakeDocx = Buffer.from('not a real zip docx file', 'utf8');
    const fakeRes = await agent
      .post(`/api/documents/${submissionId}/word`)
      .attach('file', fakeDocx, { filename: 'fake.docx', contentType: DOCX_MIME });
    expect(fakeRes.status).toBe(400);
    expect(fakeRes.body.message).toMatch(/corrupted or invalid \.docx/i);
    expect(await countStoredDocuments()).toBe(0);

    // Valid 1-page A4 .docx succeeds and streams exact bytes from MongoDB GridFS
    const validDocx = await createSyntheticDocx({ pages: 1 });
    const uploadRes = await agent
      .post(`/api/documents/${submissionId}/word`)
      .attach('file', validDocx, { filename: 'ece-a4-report.docx', contentType: DOCX_MIME });
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.data.wordDocument.pageCount).toBe(1);
    expect(uploadRes.body.data.wordDocument.isA4Size).toBe(true);
    expect(uploadRes.body.data.wordDocument.warnings).toHaveLength(0);

    const firstPublicId = uploadRes.body.data.wordDocument.publicId;
    expect(uploadRes.body.data.wordDocument.fileUrl).toBe(`/api/documents/file/${firstPublicId}`);
    expect(await hasStoredDocument(firstPublicId)).toBe(true);

    // Owner can fetch authorized download link and stream file; other user gets 403
    const ownerDl = await agent.get(`/api/documents/${submissionId}/download/word`);
    expect(ownerDl.status).toBe(200);
    expect(ownerDl.body.data.download.originalFileName).toBe('ece-a4-report.docx');
    expect(ownerDl.body.data.download.fileUrl).toBe(`/api/documents/file/${firstPublicId}?download=1`);

    const ownerStream = await agent
      .get(ownerDl.body.data.download.fileUrl)
      .buffer(true)
      .parse(binaryParser);
    expect(ownerStream.status).toBe(200);
    expect(ownerStream.headers['content-disposition']).toMatch(/^attachment;/);
    expect(Buffer.compare(ownerStream.body, validDocx)).toBe(0);

    const otherDl = await otherAgent.get(`/api/documents/${submissionId}/download/word`);
    expect(otherDl.status).toBe(403);

    const otherStream = await otherAgent.get(`/api/documents/file/${firstPublicId}`);
    expect(otherStream.status).toBe(403);

    // Replacing with a 3-page .docx warns about page count and deletes old GridFS file
    const multiPageDocx = await createSyntheticDocx({ pages: 3 });
    const replaceRes = await agent
      .post(`/api/documents/${submissionId}/word`)
      .attach('file', multiPageDocx, { filename: 'ece-3pages.docx', contentType: DOCX_MIME });
    expect(replaceRes.status).toBe(201);
    expect(replaceRes.body.data.wordDocument.pageCount).toBe(3);
    expect(
      replaceRes.body.data.wordDocument.warnings.some((w) => w.includes('3 pages')),
    ).toBe(true);
    expect(await hasStoredDocument(firstPublicId)).toBe(false);

    const secondPublicId = replaceRes.body.data.wordDocument.publicId;
    expect(await hasStoredDocument(secondPublicId)).toBe(true);

    // Removing Word document deletes second GridFS asset
    const delRes = await agent.delete(`/api/documents/${submissionId}/word`);
    expect(delRes.status).toBe(200);
    expect(await hasStoredDocument(secondPublicId)).toBe(false);
    expect(await countStoredDocuments()).toBe(0);
  });

  it('preserves Supporting Data "None" option and manages statistical rows, statistical files, and chart Excel uploads', async () => {
    const { agent, submissionId } = await setupOwner('stats.owner@tce.edu');

    // Supporting data dropdown rejects invented options and accepts "None"
    const badOpt = await agent
      .put(`/api/documents/${submissionId}/supporting-option`)
      .send({ supportingDataOption: 'CustomOption' });
    expect(badOpt.status).toBe(400);

    const goodOpt = await agent
      .put(`/api/documents/${submissionId}/supporting-option`)
      .send({ supportingDataOption: 'None' });
    expect(goodOpt.status).toBe(200);
    expect(goodOpt.body.data.supportingDataOption).toBe('None');

    // Statistical table row validation & CRUD
    const badStat = await agent
      .post(`/api/documents/${submissionId}/statistical-rows`)
      .send({ tableTitle: 'Stats 2026', indicator: 'Publications / Patents', value: '' });
    expect(badStat.status).toBe(400);

    const statRes = await agent
      .post(`/api/documents/${submissionId}/statistical-rows`)
      .send({
        tableTitle: 'ECE Academic Metrics 2026',
        reportingPeriod: 'Jan 2026 – Dec 2026',
        indicator: 'Publications / Patents',
        value: '42',
        unit: 'Count',
        verifiedSource: 'R&D Cell & IQAC',
      });
    expect(statRes.status).toBe(201);
    const rowId = statRes.body.data.row._id;

    // Chart entry with valid .xlsx file
    const validXlsx = await createSyntheticXlsx();
    const chartRes = await agent
      .post(`/api/documents/${submissionId}/charts`)
      .field({
        chartType: 'Bar Chart',
        chartTitle: 'Year-wise Publications',
        reportingPeriod: '2024–2026',
        units: 'Papers',
        legend: 'SCI, Scopus',
        verifiedSource: 'R&D Cell',
        oneLineTakeaway: 'Publications grew steadily across 2024–2026.',
      })
      .attach('file', validXlsx, { filename: 'publications.xlsx', contentType: EXCEL_MIMES[0] });
    expect(chartRes.status).toBe(201);
    const chartId = chartRes.body.data.chart._id;
    const chartPublicId = chartRes.body.data.chart.excelFile.publicId;

    // Download chart Excel metadata & stream
    const chartDl = await agent.get(
      `/api/documents/${submissionId}/download/chart?itemId=${chartId}`,
    );
    expect(chartDl.status).toBe(200);
    expect(chartDl.body.data.download.originalFileName).toBe('publications.xlsx');
    expect(await hasStoredDocument(chartPublicId)).toBe(true);

    const chartStream = await agent
      .get(chartDl.body.data.download.fileUrl)
      .buffer(true)
      .parse(binaryParser);
    expect(chartStream.status).toBe(200);
    expect(Buffer.compare(chartStream.body, validXlsx)).toBe(0);

    // Remove chart -> deletes GridFS asset
    const delChart = await agent.delete(`/api/documents/${submissionId}/charts/${chartId}`);
    expect(delChart.status).toBe(200);
    expect(await hasStoredDocument(chartPublicId)).toBe(false);

    // Remove statistical row
    const delRow = await agent.delete(`/api/documents/${submissionId}/statistical-rows/${rowId}`);
    expect(delRow.status).toBe(200);
  });
});
