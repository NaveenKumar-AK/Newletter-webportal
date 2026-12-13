import bcrypt from 'bcrypt';
import JSZip from 'jszip';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import {
  ACCOUNT_STATUSES,
  ROLES,
  SUBMISSION_STATUSES,
  VERIFICATION_STATUSES,
} from '../constants/submissionStatus.js';
import { ReviewLog } from '../models/ReviewLog.js';
import { DOCX_MIME, Submission } from '../models/Submission.js';
import { User } from '../models/User.js';
import { uploadBufferToGridFs } from '../services/gridfsStorage.service.js';
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from '../utils/passwordPolicy.js';

const DEFAULT_DUMMY_PASSWORD = process.env.SEED_PASSWORD || 'Hello@123';

const SECTOR_EMAIL_MAP = {
  Registrar: 'sector.registrar@tce.edu',
  'Dean Academics': 'sector.dean.academics@tce.edu',
  'IQAC, Registrar': 'sector.iqac@tce.edu',
  'Dean (CCE & CoE)': 'sector.dean.cce@tce.edu',
  'Dean CD': 'sector.dean.cd@tce.edu',
  'Dean R & D': 'sector.dean.rnd@tce.edu',
  'SDG Coordinator': 'sector.sdg@tce.edu',
  'TSEDA Head': 'sector.tseda@tce.edu',
  'Dean - Students': 'sector.dean.students@tce.edu',
  'Dean III': 'sector.dean.iii@tce.edu',
  Librarian: 'sector.librarian@tce.edu',
  'Chief Coordinator, Alumni': 'sector.alumni@tce.edu',
  'Dean – Infra': 'sector.dean.infra@tce.edu',
  'NCC Coordinator': 'sector.ncc@tce.edu',
  'NSS Coordinator': 'sector.nss@tce.edu',
  'YRC Coordinator': 'sector.yrc@tce.edu',
  'Associate Dean- EC': 'sector.associate.dean.ec@tce.edu',
  PED: 'sector.ped@tce.edu',
};

const YEAR_AT_A_GLANCE_SAMPLE =
  'During the 2026 academic year, the department advanced interdisciplinary research, curriculum modernization, and industry-academia collaboration across undergraduate and postgraduate programs. Faculty and students published peer-reviewed research, hosted national technical workshops, secured sponsored innovation grants, and delivered community outreach initiatives aligned with Thiagarajar College of Engineering institutional excellence and sustainable development goals.';

async function createSampleDocxBuffer(headingText) {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${headingText}</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`,
  );
  zip.file(
    'docProps/app.xml',
    '<?xml version="1.0" encoding="UTF-8"?><Properties><Pages>1</Pages></Properties>',
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function upsertUser({
  officialEmail,
  passwordHash,
  role,
  designatedCategory,
  departmentUnitName,
  inChargeName,
  designation,
}) {
  const email = officialEmail.trim().toLowerCase();
  let user = await User.findOne({ officialEmail: email });

  if (!user && role === ROLES.SECTOR_ADMIN) {
    user = await User.findOne({ role: ROLES.SECTOR_ADMIN, designatedCategory });
  }

  if (user) {
    user.passwordHash = passwordHash;
    user.accountStatus = ACCOUNT_STATUSES.ACTIVE;
    await user.save();
    return user;
  }

  return User.create({
    departmentUnitName,
    designatedCategory,
    inChargeName,
    designation,
    officialEmail: email,
    passwordHash,
    role,
    accountStatus: ACCOUNT_STATUSES.ACTIVE,
  });
}

async function createSubmissionWithDoc({
  owner,
  sectorAdmin,
  adminUser,
  title,
  description,
  submissionStatus,
  adminRemarks = '',
  docFileName,
}) {
  const docBuffer = await createSampleDocxBuffer(title);
  const submission = new Submission({
    userId: owner._id,
    sectorAdminId: sectorAdmin._id,
    title,
    description,
    departmentUnit: owner.departmentUnitName,
    inChargeName: owner.inChargeName,
    designation: owner.designation,
    designatedCategory: owner.designatedCategory,
    reportingYear: 2026,
    yearAtAGlance: YEAR_AT_A_GLANCE_SAMPLE,
    events: [
      {
        date: new Date('2026-02-18'),
        title: `${owner.departmentUnitName} Annual Technical Colloquium`,
        venue: 'TCE Main Auditorium',
        organisingInstitution: 'Thiagarajar College of Engineering',
        keyPersons: 'Dr. S. Karthikeyan, Dr. R. Meenakshi',
        designations: 'Professor & HoD, Keynote Speaker',
        participantsBeneficiaries: '240 UG & PG Students',
        outcome: 'Enhanced applied research skills and industry project mentoring across teams.',
      },
    ],
    achievements: [
      {
        achievementTitle: 'Best Institutional Innovation Award 2026',
        date: new Date('2026-03-12'),
        recipientName: 'A. Harishankar',
        designation: 'Final Year Student',
        awardingInstitution: 'ISTE Tamil Nadu Section',
        rankPrize: 'First Prize',
        place: 'Madurai',
        description: 'Recognized for building an energy-efficient campus microgrid monitoring solution.',
      },
    ],
    statisticalTables: [
      {
        tableTitle: `${owner.departmentUnitName} 2026 Highlights`,
        reportingPeriod: 'Jan 2026 – Dec 2026',
        indicator: 'Publications / Patents',
        value: '28',
        unit: 'Count',
        verifiedSource: 'IQAC & R&D Cell',
      },
    ],
    supportingDataOption: 'None',
    verificationStatus:
      submissionStatus === SUBMISSION_STATUSES.APPROVED ||
      submissionStatus === SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL
        ? VERIFICATION_STATUSES.VERIFIED
        : VERIFICATION_STATUSES.PENDING,
    verificationConfirmed: true,
    verificationConfirmedAt: new Date(),
    submissionStatus,
    adminRemarks,
    submittedAt: new Date(),
    reviewedAt: submissionStatus === SUBMISSION_STATUSES.APPROVED ? new Date() : null,
    reviewedBy: submissionStatus === SUBMISSION_STATUSES.APPROVED ? adminUser._id : null,
  });

  const uploaded = await uploadBufferToGridFs('documents', docBuffer, {
    urlPrefix: '/api/documents/file',
    submissionId: String(submission._id),
    subfolder: 'word-documents',
    mimeType: DOCX_MIME,
    originalFileName: docFileName,
  });

  submission.wordDocument = {
    originalFileName: docFileName,
    fileUrl: uploaded.fileUrl,
    publicId: uploaded.publicId,
    mimeType: DOCX_MIME,
    fileSize: docBuffer.length,
    pageCount: 1,
    isA4Size: true,
    warnings: [],
    uploadedAt: new Date(),
  };

  await submission.save();

  await ReviewLog.create({
    submissionId: submission._id,
    actorId: owner._id,
    actorRole: ROLES.USER,
    previousStatus: SUBMISSION_STATUSES.DRAFT,
    newStatus: SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION,
    remarks: 'Submitted for sector administrator verification.',
  });

  if (
    submissionStatus === SUBMISSION_STATUSES.UNDER_SECTOR_REVIEW ||
    submissionStatus === SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL ||
    submissionStatus === SUBMISSION_STATUSES.APPROVED
  ) {
    await ReviewLog.create({
      submissionId: submission._id,
      actorId: sectorAdmin._id,
      actorRole: ROLES.SECTOR_ADMIN,
      previousStatus: SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION,
      newStatus: SUBMISSION_STATUSES.UNDER_SECTOR_REVIEW,
      remarks: 'Picked up for sector verification.',
    });
  }

  if (
    submissionStatus === SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL ||
    submissionStatus === SUBMISSION_STATUSES.APPROVED
  ) {
    await ReviewLog.create({
      submissionId: submission._id,
      actorId: sectorAdmin._id,
      actorRole: ROLES.SECTOR_ADMIN,
      previousStatus: SUBMISSION_STATUSES.UNDER_SECTOR_REVIEW,
      newStatus: SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL,
      remarks: 'Verified by sector administrator and forwarded for final approval.',
    });
  }

  if (submissionStatus === SUBMISSION_STATUSES.APPROVED) {
    await ReviewLog.create({
      submissionId: submission._id,
      adminId: adminUser._id,
      actorId: adminUser._id,
      actorRole: ROLES.ADMIN,
      previousStatus: SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL,
      newStatus: SUBMISSION_STATUSES.APPROVED,
      remarks: adminRemarks || 'Approved for TCE Annual Newsletter 2026.',
    });
  }

  return submission;
}

async function seedDummyData() {
  if (!isStrongPassword(DEFAULT_DUMMY_PASSWORD)) {
    throw new Error(`SEED_PASSWORD invalid: ${PASSWORD_POLICY_MESSAGE}`);
  }

  const passwordHash = await bcrypt.hash(DEFAULT_DUMMY_PASSWORD, 12);

  try {
    await connectDatabase();

    // 1. Seed / update ADMIN account
    const adminUser = await upsertUser({
      officialEmail: process.env.ADMIN_EMAIL || 'admin@tce.edu',
      passwordHash,
      role: ROLES.ADMIN,
      designatedCategory: DESIGNATED_PERSONS[0],
      departmentUnitName: 'Editorial Office',
      inChargeName: 'Chief Newsletter Editor',
      designation: 'Editorial Administrator',
    });

    // 2. Seed / update all 18 SECTOR_ADMIN accounts
    const sectorAdminsByCategory = {};
    for (const category of DESIGNATED_PERSONS) {
      const email = SECTOR_EMAIL_MAP[category];
      const sectorAdmin = await upsertUser({
        officialEmail: email,
        passwordHash,
        role: ROLES.SECTOR_ADMIN,
        designatedCategory: category,
        departmentUnitName: `${category} Sector`,
        inChargeName: `${category} Lead`,
        designation: 'Sector Administrator',
      });
      sectorAdminsByCategory[category] = sectorAdmin;
    }

    // 3. Seed dummy unit USER accounts and dummy submissions if missing
    const sampleConfigs = [
      {
        email: 'demo.registrar.unit@tce.edu',
        departmentUnitName: 'Computer Science and Engineering',
        designatedCategory: 'Registrar',
        inChargeName: 'Dr. R. Anand',
        designation: 'Newsletter Coordinator',
        submissions: [
          {
            title: 'CSE Annual Academic & Research Highlights 2026',
            description: 'Departmental newsletter entry awaiting sector verification.',
            submissionStatus: SUBMISSION_STATUSES.PENDING_SECTOR_VERIFICATION,
            docFileName: 'CSE_Newsletter_2026.docx',
          },
          {
            title: 'CSE Industry Collaboration & Workshop Digest 2026',
            description: 'Departmental workshops and MoUs currently under sector review.',
            submissionStatus: SUBMISSION_STATUSES.UNDER_SECTOR_REVIEW,
            docFileName: 'CSE_Workshops_2026.docx',
          },
        ],
      },
      {
        email: 'demo.academics.unit@tce.edu',
        departmentUnitName: 'Electronics and Communication Engineering',
        designatedCategory: 'Dean Academics',
        inChargeName: 'Dr. P. Meenakshi',
        designation: 'Faculty Coordinator',
        submissions: [
          {
            title: 'ECE Curriculum & Student Innovation Report 2026',
            description: 'Verified by Dean Academics sector admin and awaiting final admin approval.',
            submissionStatus: SUBMISSION_STATUSES.PENDING_ADMIN_APPROVAL,
            docFileName: 'ECE_Annual_Report_2026.docx',
          },
        ],
      },
      {
        email: 'demo.students.unit@tce.edu',
        departmentUnitName: 'Student Welfare & Clubs Cell',
        designatedCategory: 'Dean - Students',
        inChargeName: 'Dr. M. Velmurugan',
        designation: 'Student Affairs Coordinator',
        submissions: [
          {
            title: 'Student Clubs, Cultural & Outreach Report 2026',
            description: 'Approved entry ready for newsletter compilation.',
            submissionStatus: SUBMISSION_STATUSES.APPROVED,
            adminRemarks: 'Verified and approved for publication.',
            docFileName: 'Student_Clubs_2026.docx',
          },
        ],
      },
    ];

    let createdSubmissions = 0;
    for (const cfg of sampleConfigs) {
      const owner = await upsertUser({
        officialEmail: cfg.email,
        passwordHash,
        role: ROLES.USER,
        designatedCategory: cfg.designatedCategory,
        departmentUnitName: cfg.departmentUnitName,
        inChargeName: cfg.inChargeName,
        designation: cfg.designation,
      });

      const existingCount = await Submission.countDocuments({ userId: owner._id });
      if (existingCount === 0) {
        const sectorAdmin = sectorAdminsByCategory[cfg.designatedCategory];
        for (const sub of cfg.submissions) {
          await createSubmissionWithDoc({
            owner,
            sectorAdmin,
            adminUser,
            ...sub,
          });
          createdSubmissions += 1;
        }
      }
    }

    console.log(
      JSON.stringify(
        {
          adminEmail: adminUser.officialEmail,
          sectorAdminsCount: Object.keys(sectorAdminsByCategory).length,
          sectorSampleEmails: [
            SECTOR_EMAIL_MAP.Registrar,
            SECTOR_EMAIL_MAP['Dean Academics'],
            SECTOR_EMAIL_MAP['Dean - Students'],
          ],
          createdSubmissions,
          password: DEFAULT_DUMMY_PASSWORD,
        },
        null,
        2,
      ),
    );
  } finally {
    await disconnectDatabase();
  }
}

seedDummyData().catch((error) => {
  console.error('Failed to seed dummy data:', error.message);
  process.exitCode = 1;
});
