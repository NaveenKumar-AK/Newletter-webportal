import mongoose from 'mongoose';
import { CAPTION_MAX_WORDS, CAPTION_MIN_WORDS, isWithinWordRange } from '../utils/wordCount.js';

export const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png'];
export const MIN_IMAGE_BYTES = 1 * 1024 * 1024; // 1 MB
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export function isValidPrintResolution(width, height) {
  return (width >= 2000 && height >= 1500) || (width >= 1500 && height >= 2000);
}

const dpiMetadataSchema = new mongoose.Schema(
  {
    xDpi: { type: Number, default: null },
    yDpi: { type: Number, default: null },
    printWidthInches: { type: Number, default: null },
    printHeightInches: { type: Number, default: null },
    meets300DpiEstimate: { type: Boolean, default: null },
    advisoryNote: {
      type: String,
      default: 'DPI metadata alone cannot guarantee physical print quality.',
    },
  },
  { _id: false },
);

const qualityCheckItemSchema = new mongoose.Schema(
  {
    code: { type: String, required: true },
    level: { type: String, enum: ['PASS', 'WARNING', 'FAILED'], required: true },
    message: { type: String, required: true },
  },
  { _id: false },
);

const qualityReportSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ['PASS', 'WARNING', 'FAILED'], default: 'PASS' },
    requiresAdminReview: { type: Boolean, default: false },
    sharpnessScore: { type: Number, default: null },
    bytesPerPixel: { type: Number, default: null },
    checks: { type: [qualityCheckItemSchema], default: [] },
  },
  { _id: false },
);

const additionalOriginalFileSchema = new mongoose.Schema(
  {
    originalFileUrl: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    fileSize: {
      type: Number,
      required: true,
      min: [MIN_IMAGE_BYTES, 'Photograph file size must be at least 1 MB'],
      max: [MAX_IMAGE_BYTES, 'Photograph file size cannot exceed 10 MB'],
    },
    mimeType: {
      type: String,
      required: true,
      enum: ALLOWED_IMAGE_MIMES,
    },
    width: { type: Number, required: true, min: 1500 },
    height: { type: Number, required: true, min: 1500 },
    dpiMetadata: { type: dpiMetadataSchema, default: () => ({}) },
    qualityReport: { type: qualityReportSchema, default: () => ({}) },
  },
  { _id: false },
);

const sharedPhotoAssetFields = {
  originalFileUrl: {
    type: String,
    required: [true, 'Original file URL is required'],
    trim: true,
  },
  publicId: {
    type: String,
    required: [true, 'Photograph storage ID is required'],
    trim: true,
  },
  fileSize: {
    type: Number,
    required: [true, 'File size is required'],
    min: [MIN_IMAGE_BYTES, 'Photograph file size must be at least 1 MB'],
    max: [MAX_IMAGE_BYTES, 'Photograph file size cannot exceed 10 MB'],
  },
  mimeType: {
    type: String,
    required: [true, 'MIME type is required'],
    enum: {
      values: ALLOWED_IMAGE_MIMES,
      message: 'Only JPG, JPEG, and PNG photographs are accepted',
    },
  },
  width: {
    type: Number,
    required: [true, 'Image width is required'],
    min: [1500, 'Image width must satisfy minimum print dimensions'],
  },
  height: {
    type: Number,
    required: [true, 'Image height is required'],
    min: [1500, 'Image height must satisfy minimum print dimensions'],
  },
  dpiMetadata: {
    type: dpiMetadataSchema,
    default: () => ({}),
  },
  qualityReport: {
    type: qualityReportSchema,
    default: () => ({}),
  },
  additionalOriginalFiles: {
    type: [additionalOriginalFileSchema],
    default: [],
    validate: {
      validator: (arr) => Array.isArray(arr) && arr.length <= 1,
      message: 'Maximum two original photographs are permitted per photograph entry',
    },
  },
  isScreenshotWarning: {
    type: Boolean,
    default: false,
  },
  reviewWarningNote: {
    type: String,
    default: '',
    trim: true,
  },
};

function attachPrintResolutionValidator(schema) {
  schema.pre('validate', function validateImageDimensions(next) {
    if (this.width && this.height && !isValidPrintResolution(this.width, this.height)) {
      this.invalidate(
        'width',
        'Photograph dimensions must be at least 2000 x 1500 pixels (or 1500 x 2000 portrait)',
      );
    }
    if (Array.isArray(this.additionalOriginalFiles)) {
      for (const file of this.additionalOriginalFiles) {
        if (!isValidPrintResolution(file.width, file.height)) {
          this.invalidate(
            'additionalOriginalFiles',
            'Additional photograph must be at least 2000 x 1500 pixels (or 1500 x 2000 portrait)',
          );
        }
      }
    }
    next();
  });
}

/**
 * Event photograph schema preserves Photograph Title + Original Photograph Upload alone.
 */
export const eventPhotographSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Photograph title is required'],
      trim: true,
      maxlength: [200, 'Photograph title cannot exceed 200 characters'],
    },
    ...sharedPhotoAssetFields,
  },
  {
    timestamps: true,
  },
);
attachPrintResolutionValidator(eventPhotographSchema);

/**
 * Achievement (and legacy global) photograph schema preserves full metadata + 20-40 word caption.
 */
export const photographSchema = new mongoose.Schema(
  {
    date: {
      type: Date,
      required: [true, 'Photograph date is required'],
    },
    title: {
      type: String,
      required: [true, 'Photograph title is required'],
      trim: true,
      maxlength: [200, 'Photograph title cannot exceed 200 characters'],
    },
    venue: {
      type: String,
      required: [true, 'Photograph venue is required'],
      trim: true,
      maxlength: [200, 'Photograph venue cannot exceed 200 characters'],
    },
    namesAndDesignations: {
      type: String,
      required: [true, 'Names and designations are required'],
      trim: true,
      maxlength: [500, 'Names and designations cannot exceed 500 characters'],
    },
    significance: {
      type: String,
      required: [true, 'Photograph significance is required'],
      trim: true,
      maxlength: [500, 'Significance cannot exceed 500 characters'],
    },
    caption: {
      type: String,
      required: [true, 'Photograph caption is required'],
      trim: true,
      validate: {
        validator: (value) => isWithinWordRange(value, CAPTION_MIN_WORDS, CAPTION_MAX_WORDS),
        message: `Photograph caption must be between ${CAPTION_MIN_WORDS} and ${CAPTION_MAX_WORDS} words`,
      },
    },
    ...sharedPhotoAssetFields,
  },
  {
    timestamps: true,
  },
);
attachPrintResolutionValidator(photographSchema);

export const Photograph = mongoose.model('Photograph', photographSchema);
export default Photograph;
