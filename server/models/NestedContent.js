import mongoose from 'mongoose';

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const EXCEL_MIMES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
];
export const PDF_MIME = 'application/pdf';
export const ALLOWED_DOCUMENT_MIMES = [DOCX_MIME, ...EXCEL_MIMES, PDF_MIME];
export const CHART_TYPES = ['Bar Chart', 'Line Graph', 'Pie / Doughnut Chart'];

export const relatedDocumentSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: '', maxlength: 200 },
    originalFileName: { type: String, required: true, trim: true },
    fileUrl: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    mimeType: {
      type: String,
      required: true,
      enum: {
        values: ALLOWED_DOCUMENT_MIMES,
        message: 'Document must be a valid .docx, .xlsx, .xls, or .pdf file',
      },
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
      max: [15 * 1024 * 1024, 'Document file size cannot exceed 15 MB'],
    },
    pageCount: { type: Number, default: null },
    isA4Size: { type: Boolean, default: null },
    warnings: { type: [String], default: [] },
    uploadedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export const excelAssetSchema = new mongoose.Schema(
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

export const chartEntrySchema = new mongoose.Schema(
  {
    chartType: {
      type: String,
      enum: CHART_TYPES,
      default: 'Bar Chart',
    },
    chartCategory: { type: String, trim: true, default: '', maxlength: 150 },
    chartTitle: { type: String, trim: true, default: '', maxlength: 200 },
    reportingPeriod: { type: String, trim: true, default: '', maxlength: 150 },
    verifiedSource: { type: String, trim: true, default: '', maxlength: 250 },
    oneLineTakeaway: { type: String, trim: true, default: '', maxlength: 300 },
    excelFile: { type: excelAssetSchema, default: null },
    // Legacy optional fields kept solely for backward compatibility with older records
    units: { type: String, trim: true, default: '', maxlength: 150 },
    legend: { type: String, trim: true, default: '', maxlength: 300 },
  },
  { timestamps: true },
);
