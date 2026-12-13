import mongoose from 'mongoose';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import {
  SUBMISSION_STATUSES,
  SUBMISSION_STATUS_LIST,
  VERIFICATION_STATUSES,
} from '../constants/submissionStatus.js';
import { eventSchema } from './Event.js';
import { achievementSchema } from './Achievement.js';
import { photographSchema } from './Photograph.js';
import {
  YEAR_AT_A_GLANCE_MAX_WORDS,
  YEAR_AT_A_GLANCE_MIN_WORDS,
  isWithinWordRange,
} from '../utils/wordCount.js';

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const EXCEL_MIMES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
];
export const SUPPORTING_DATA_OPTIONS = ['None'];
export const CHART_TYPES = ['Bar Chart', 'Line Graph', 'Pie / Doughnut Chart'];

const wordDocumentSchema = new mongoose.Schema(
  {
    originalFileName: { type: String, required: true, trim: true },
    fileUrl: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    mimeType: {
      type: String,
      required: true,
      enum: {
        values: [DOCX_MIME],
        message: 'Word document must be a valid .docx file',
      },
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
      max: [10 * 1024 * 1024, 'Word document cannot exceed 10 MB'],
    },
    pageCount: { type: Number, default: null },
    isA4Size: { type: Boolean, default: null },
    warnings: { type: [String], default: [] },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const statisticalFileSchema = new mongoose.Schema(
  {
    originalFileName: { type: String, required: true, trim: true },
    fileUrl: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    mimeType: {
      type: String,
      required: true,
      enum: [DOCX_MIME, ...EXCEL_MIMES],
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
      max: [15 * 1024 * 1024, 'Statistical source file cannot exceed 15 MB'],
    },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const statisticalTableRowSchema = new mongoose.Schema(
  {
    tableTitle: { type: String, required: true, trim: true, maxlength: 200 },
    reportingPeriod: { type: String, required: true, trim: true, maxlength: 150 },
    indicator: { type: String, required: true, trim: true, maxlength: 150 },
    value: { type: String, required: true, trim: true, maxlength: 100 },
    unit: { type: String, required: true, trim: true, maxlength: 100 },
    verifiedSource: { type: String, required: true, trim: true, maxlength: 250 },
  },
  { timestamps: true },
);

const excelAssetSchema = new mongoose.Schema(
  {
    originalFileName: { type: String, required: true, trim: true },
    fileUrl: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    mimeType: {
      type: String,
      required: true,
      enum: EXCEL_MIMES,
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
      max: [15 * 1024 * 1024, 'Chart Excel file cannot exceed 15 MB'],
    },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const chartEntrySchema = new mongoose.Schema(
  {
    chartType: {
      type: String,
      required: true,
      enum: CHART_TYPES,
    },
    chartTitle: { type: String, required: true, trim: true, maxlength: 200 },
    reportingPeriod: { type: String, required: true, trim: true, maxlength: 150 },
    units: { type: String, required: true, trim: true, maxlength: 150 },
    legend: { type: String, trim: true, default: '', maxlength: 300 },
    verifiedSource: { type: String, required: true, trim: true, maxlength: 250 },
    oneLineTakeaway: { type: String, required: true, trim: true, maxlength: 300 },
    excelFile: { type: excelAssetSchema, required: true },
  },
  { timestamps: true },
);

const supportingDataSchema = new mongoose.Schema(
  {
    originalFileName: { type: String, required: true, trim: true },
    fileUrl: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    mimeType: {
      type: String,
      required: true,
      enum: {
        values: EXCEL_MIMES,
        message: 'Supporting statistical data must be an Excel (.xlsx or .xls) file',
      },
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
      max: [15 * 1024 * 1024, 'Supporting Excel file cannot exceed 15 MB'],
    },
    reportingPeriod: {
      type: String,
      required: [true, 'Reporting period is required for statistical data'],
      trim: true,
    },
    units: {
      type: String,
      required: [true, 'Measurement units are required for statistical data'],
      trim: true,
    },
    verifiedSource: {
      type: String,
      required: [true, 'Verified source information is required for statistical data'],
      trim: true,
    },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const submissionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Submission owner userId is required'],
      index: true,
    },
    sectorAdminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    title: {
      type: String,
      default: '',
      trim: true,
      maxlength: [200, 'Newsletter title cannot exceed 200 characters'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: [2000, 'Newsletter description cannot exceed 2000 characters'],
    },
    departmentUnit: {
      type: String,
      required: [true, 'Department / Unit is required'],
      trim: true,
      maxlength: [150, 'Department / Unit cannot exceed 150 characters'],
    },
    inChargeName: {
      type: String,
      default: '',
      trim: true,
      maxlength: [120, 'In-charge Name cannot exceed 120 characters'],
    },
    designation: {
      type: String,
      default: '',
      trim: true,
      maxlength: [120, 'Designation cannot exceed 120 characters'],
    },
    designatedCategory: {
      type: String,
      required: [true, 'Designated category is required'],
      enum: {
        values: DESIGNATED_PERSONS,
        message: 'Invalid designated person category',
      },
      index: true,
    },
    reportingYear: {
      type: Number,
      required: [true, 'Reporting year is required'],
      default: 2026,
      min: [2020, 'Reporting year must be 2020 or later'],
      max: [2100, 'Reporting year is out of range'],
    },
    yearAtAGlance: {
      type: String,
      default: '',
      trim: true,
      validate: {
        validator(value) {
          if (this.submissionStatus === SUBMISSION_STATUSES.DRAFT) {
            return true;
          }
          return isWithinWordRange(
            value,
            YEAR_AT_A_GLANCE_MIN_WORDS,
            YEAR_AT_A_GLANCE_MAX_WORDS,
          );
        },
        message: `Year at a Glance must be between ${YEAR_AT_A_GLANCE_MIN_WORDS} and ${YEAR_AT_A_GLANCE_MAX_WORDS} words before submission`,
      },
    },
    events: {
      type: [eventSchema],
      default: [],
    },
    achievements: {
      type: [achievementSchema],
      default: [],
    },
    photographs: {
      type: [photographSchema],
      default: [],
    },
    wordDocument: {
      type: wordDocumentSchema,
      default: null,
    },
    supportingDataOption: {
      type: String,
      enum: SUPPORTING_DATA_OPTIONS,
      default: 'None',
    },
    statisticalTables: {
      type: [statisticalTableRowSchema],
      default: [],
    },
    statisticalFile: {
      type: statisticalFileSchema,
      default: null,
    },
    chartEntries: {
      type: [chartEntrySchema],
      default: [],
    },
    supportingData: {
      type: supportingDataSchema,
      default: null,
    },
    verificationStatus: {
      type: String,
      enum: Object.values(VERIFICATION_STATUSES),
      default: VERIFICATION_STATUSES.PENDING,
    },
    verificationConfirmed: {
      type: Boolean,
      default: false,
    },
    verificationConfirmedAt: {
      type: Date,
      default: null,
    },
    submitIdempotencyKey: {
      type: String,
      default: null,
    },
    submissionStatus: {
      type: String,
      enum: SUBMISSION_STATUS_LIST,
      default: SUBMISSION_STATUSES.DRAFT,
      index: true,
    },
    adminRemarks: {
      type: String,
      default: '',
      trim: true,
      maxlength: [2000, 'Admin remarks cannot exceed 2000 characters'],
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  },
);

submissionSchema.index({ userId: 1, createdAt: -1 });
submissionSchema.index({ submissionStatus: 1, reportingYear: 1 });
submissionSchema.index({ designatedCategory: 1, submissionStatus: 1 });
submissionSchema.index({ sectorAdminId: 1, submissionStatus: 1, updatedAt: -1 });

export const Submission = mongoose.model('Submission', submissionSchema);
export default Submission;
