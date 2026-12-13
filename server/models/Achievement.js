import mongoose from 'mongoose';
import { photographSchema } from './Photograph.js';
import { chartEntrySchema, relatedDocumentSchema } from './NestedContent.js';

export const achievementSchema = new mongoose.Schema(
  {
    // Required fields
    achievementTitle: {
      type: String,
      required: [true, 'Achievement / Activity Title is required'],
      trim: true,
      maxlength: [200, 'Achievement title cannot exceed 200 characters'],
    },
    date: {
      type: Date,
      default: null,
    },
    reportingPeriod: {
      type: String,
      default: '',
      trim: true,
      maxlength: [150, 'Date or reporting period cannot exceed 150 characters'],
    },
    description: {
      type: String,
      required: [true, 'Achievement description / details is required'],
      trim: true,
      maxlength: [1500, 'Description cannot exceed 1500 characters'],
    },
    // Optional fields (never compulsory)
    achievementCategory: {
      type: String,
      default: '',
      trim: true,
      maxlength: [150, 'Achievement category cannot exceed 150 characters'],
    },
    studentsParticipated: {
      type: String,
      default: '',
      trim: true,
      maxlength: [100, 'Number of students participated cannot exceed 100 characters'],
    },
    facultyParticipated: {
      type: String,
      default: '',
      trim: true,
      maxlength: [100, 'Number of faculty participated cannot exceed 100 characters'],
    },
    participantsBeneficiaries: {
      type: String,
      default: '',
      trim: true,
      maxlength: [200, 'Participants / beneficiaries cannot exceed 200 characters'],
    },
    organisedBy: {
      type: String,
      default: '',
      trim: true,
      maxlength: [200, 'Organised by cannot exceed 200 characters'],
    },
    awardingInstitution: {
      type: String,
      default: '',
      trim: true,
      maxlength: [200, 'Awarding institution cannot exceed 200 characters'],
    },
    awardRecognitionDetails: {
      type: String,
      default: '',
      trim: true,
      maxlength: [300, 'Award / recognition details cannot exceed 300 characters'],
    },
    rankPosition: {
      type: String,
      default: '',
      trim: true,
      maxlength: [150, 'Rank / position cannot exceed 150 characters'],
    },
    prizeDetails: {
      type: String,
      default: '',
      trim: true,
      maxlength: [200, 'Prize details cannot exceed 200 characters'],
    },
    place: {
      type: String,
      default: '',
      trim: true,
      maxlength: [150, 'Place cannot exceed 150 characters'],
    },
    keyPersons: {
      type: String,
      default: '',
      trim: true,
      maxlength: [300, 'Key persons / faculty coordinators cannot exceed 300 characters'],
    },
    additionalRemarks: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'Additional remarks cannot exceed 500 characters'],
    },
    // Legacy optional fields preserved for backward compatibility
    recipientName: {
      type: String,
      default: '',
      trim: true,
      maxlength: [150, 'Recipient name cannot exceed 150 characters'],
    },
    designation: {
      type: String,
      default: '',
      trim: true,
      maxlength: [150, 'Designation cannot exceed 150 characters'],
    },
    rankPrize: {
      type: String,
      default: '',
      trim: true,
      maxlength: [150, 'Rank / Prize cannot exceed 150 characters'],
    },
    // Nested related content
    photographs: {
      type: [photographSchema],
      default: [],
    },
    documents: {
      type: [relatedDocumentSchema],
      default: [],
    },
    charts: {
      type: [chartEntrySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

achievementSchema.pre('validate', function validateDateOrPeriod(next) {
  if (!this.date && !String(this.reportingPeriod || '').trim()) {
    this.invalidate('reportingPeriod', 'Date or Reporting Period is required');
  }
  next();
});

export const Achievement = mongoose.model('Achievement', achievementSchema);
export default Achievement;
