import { z } from 'zod';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import { SUBMISSION_STATUSES } from '../constants/submissionStatus.js';
import {
  CAPTION_MAX_WORDS,
  CAPTION_MIN_WORDS,
  YEAR_AT_A_GLANCE_MAX_WORDS,
  YEAR_AT_A_GLANCE_MIN_WORDS,
  isWithinWordRange,
} from '../utils/wordCount.js';
import {
  ALLOWED_IMAGE_MIMES,
  MAX_IMAGE_BYTES,
  MIN_IMAGE_BYTES,
  isValidPrintResolution,
} from '../models/Photograph.js';
import {
  CHART_TYPES,
  EXCEL_MIMES,
  SUPPORTING_DATA_OPTIONS,
} from '../models/Submission.js';

const requiredValidDateSchema = z.preprocess(
  (val) => {
    if (val === '' || val === null || val === undefined) return undefined;
    return val;
  },
  z.coerce
    .date({
      required_error: 'Date is required',
      invalid_type_error: 'Please provide a valid date',
    })
    .refine(
      (date) => {
        const year = date.getUTCFullYear();
        return year >= 2020 && year <= 2030;
      },
      { message: 'Date must fall between 2020 and 2030' },
    ),
);

const optionalValidDateSchema = z.preprocess(
  (val) => {
    if (val === '' || val === null || val === undefined) return null;
    return val;
  },
  z
    .union([
      z.null(),
      z.coerce
        .date({ invalid_type_error: 'Please provide a valid date' })
        .refine(
          (date) => {
            const year = date.getUTCFullYear();
            return year >= 2020 && year <= 2030;
          },
          { message: 'Date must fall between 2020 and 2030' },
        ),
    ])
    .optional(),
);

export const eventInputSchema = z.object({
  date: requiredValidDateSchema,
  title: z.string().trim().min(2, 'Event title is required').max(200),
  venue: z.string().trim().min(2, 'Venue is required').max(200),
  organisingInstitution: z.string().trim().min(2, 'Organising institution is required').max(200),
  keyPersons: z.string().trim().min(2, 'Key persons are required').max(500),
  designations: z.string().trim().min(2, 'Designations are required').max(500),
  participantsBeneficiaries: z
    .string()
    .trim()
    .min(1, 'Participants / beneficiaries information is required')
    .max(200),
  outcome: z.string().trim().min(2, 'Event outcome is required').max(1000),
});

const achievementFieldsShape = {
  achievementTitle: z.string().trim().min(2, 'Achievement / Activity Title is required').max(200),
  date: optionalValidDateSchema,
  reportingPeriod: z.string().trim().max(150).optional().default(''),
  dateOrPeriod: z.string().trim().max(150).optional(),
  description: z.string().trim().min(2, 'Description / Details is required').max(1500),
  achievementCategory: z.string().trim().max(150).optional().default(''),
  studentsParticipated: z.union([z.string().trim().max(100), z.number()]).optional().default('').transform((v) => String(v ?? '')),
  facultyParticipated: z.union([z.string().trim().max(100), z.number()]).optional().default('').transform((v) => String(v ?? '')),
  participantsBeneficiaries: z.string().trim().max(200).optional().default(''),
  organisedBy: z.string().trim().max(200).optional().default(''),
  awardingInstitution: z.string().trim().max(200).optional().default(''),
  awardRecognitionDetails: z.string().trim().max(300).optional().default(''),
  rankPosition: z.string().trim().max(150).optional().default(''),
  prizeDetails: z.string().trim().max(200).optional().default(''),
  place: z.string().trim().max(150).optional().default(''),
  keyPersons: z.string().trim().max(300).optional().default(''),
  additionalRemarks: z.string().trim().max(500).optional().default(''),
  // Legacy optional fields
  recipientName: z.string().trim().max(150).optional().default(''),
  designation: z.string().trim().max(150).optional().default(''),
  rankPrize: z.string().trim().max(150).optional().default(''),
};

function normalizeAchievementDateOrPeriod(data) {
  const result = { ...data };
  const rawPeriod = (result.dateOrPeriod ?? result.reportingPeriod ?? '').trim();
  if (result.dateOrPeriod !== undefined) {
    delete result.dateOrPeriod;
    result.reportingPeriod = rawPeriod;
    if (!result.date && /^\d{4}-\d{2}-\d{2}$/.test(rawPeriod)) {
      const parsed = new Date(rawPeriod);
      if (!Number.isNaN(parsed.getTime())) {
        result.date = parsed;
      }
    }
  }
  return result;
}

export const achievementInputSchema = z
  .object(achievementFieldsShape)
  .superRefine((data, ctx) => {
    const hasDate = Boolean(data.date);
    const hasPeriod = Boolean((data.reportingPeriod || data.dateOrPeriod || '').trim());
    if (!hasDate && !hasPeriod) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reportingPeriod'],
        message: 'Date or Reporting Period is required',
      });
    }
  })
  .transform(normalizeAchievementDateOrPeriod);

export const achievementUpdateSchema = z
  .object(achievementFieldsShape)
  .partial()
  .transform(normalizeAchievementDateOrPeriod);

export const eventPhotographMetadataSchema = z.object({
  title: z.string().trim().min(2, 'Photograph Title is required').max(200),
  reviewWarningNote: z.string().trim().max(500).optional().default(''),
});

export const photographMetadataSchema = z.object({
  date: requiredValidDateSchema,
  title: z.string().trim().min(2, 'Photograph Title is required').max(200),
  venue: z.string().trim().min(2, 'Venue is required').max(200),
  namesAndDesignations: z
    .string()
    .trim()
    .min(2, 'Names and designations are required')
    .max(500),
  significance: z.string().trim().min(2, 'Significance is required').max(500),
  caption: z
    .string()
    .trim()
    .refine((val) => isWithinWordRange(val, CAPTION_MIN_WORDS, CAPTION_MAX_WORDS), {
      message: 'Please provide a caption containing 20–40 words.',
    }),
  reviewWarningNote: z.string().trim().max(500).optional().default(''),
});

export const photographBaseSchema = z.object({
  date: z.coerce.date(),
  title: z.string().trim().min(2).max(200),
  venue: z.string().trim().min(2).max(200),
  namesAndDesignations: z.string().trim().min(2).max(500),
  significance: z.string().trim().min(2).max(500),
  caption: z
    .string()
    .trim()
    .refine((val) => isWithinWordRange(val, CAPTION_MIN_WORDS, CAPTION_MAX_WORDS), {
      message: `Photograph caption must be between ${CAPTION_MIN_WORDS} and ${CAPTION_MAX_WORDS} words`,
    }),
  originalFileUrl: z
    .string()
    .trim()
    .refine(
      (value) => value.startsWith('/api/') || z.string().url().safeParse(value).success,
      'Valid photograph URL or API path is required',
    ),
  publicId: z.string().trim().min(1),
  fileSize: z.number().int().min(MIN_IMAGE_BYTES).max(MAX_IMAGE_BYTES),
  mimeType: z.enum(ALLOWED_IMAGE_MIMES),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  dpiMetadata: z
    .object({
      xDpi: z.number().nullable().optional(),
      yDpi: z.number().nullable().optional(),
      printWidthInches: z.number().nullable().optional(),
      printHeightInches: z.number().nullable().optional(),
      meets300DpiEstimate: z.boolean().nullable().optional(),
      advisoryNote: z.string().optional(),
    })
    .optional(),
  isScreenshotWarning: z.boolean().optional(),
  reviewWarningNote: z.string().trim().max(500).optional(),
});

export const photographInputSchema = photographBaseSchema.refine(
  (data) => isValidPrintResolution(data.width, data.height),
  {
    message: 'Photograph must be at least 2000 x 1500 pixels (or 1500 x 2000 portrait)',
    path: ['width'],
  },
);

export const photographUpdateSchema = photographBaseSchema.partial().refine(
  (data) => {
    if (data.width !== undefined && data.height !== undefined) {
      return isValidPrintResolution(data.width, data.height);
    }
    return true;
  },
  {
    message: 'Photograph must be at least 2000 x 1500 pixels (or 1500 x 2000 portrait)',
    path: ['width'],
  },
);

export const supportingDataOptionSchema = z
  .object({
    supportingDataOption: z.enum(SUPPORTING_DATA_OPTIONS, {
      errorMap: () => ({ message: 'Supporting data option must be None' }),
    }),
  })
  .strict();

export const statisticalRowInputSchema = z
  .object({
    tableTitle: z.string().trim().min(2, 'Table Title is required').max(200),
    reportingPeriod: z.string().trim().min(2, 'Reporting Period is required').max(150),
    indicator: z.string().trim().min(2, 'Indicator is required').max(150),
    value: z.string().trim().min(1, 'Value is required').max(100),
    unit: z.string().trim().min(1, 'Unit is required').max(100),
    verifiedSource: z.string().trim().min(2, 'Verified Source is required').max(250),
  })
  .strict();

export const chartEntryInputSchema = z
  .object({
    chartType: z
      .enum(CHART_TYPES, {
        errorMap: () => ({ message: 'Select Bar Chart, Line Graph, or Pie / Doughnut Chart' }),
      })
      .optional()
      .default('Bar Chart'),
    chartCategory: z.string().trim().max(150).optional().default(''),
    chartTitle: z.string().trim().max(200).optional().default(''),
    reportingPeriod: z.string().trim().max(150).optional().default(''),
    verifiedSource: z.string().trim().max(250).optional().default(''),
    oneLineTakeaway: z.string().trim().max(300).optional().default(''),
  });

export const relatedDocumentMetadataSchema = z.object({
  title: z.string().trim().max(200).optional().default(''),
});

export const supportingDataInputSchema = z.object({
  originalFileName: z.string().trim().min(1),
  fileUrl: z
    .string()
    .trim()
    .refine(
      (value) => value.startsWith('/api/') || z.string().url().safeParse(value).success,
      'Valid file URL or API path is required',
    ),
  publicId: z.string().trim().min(1),
  mimeType: z.enum(EXCEL_MIMES),
  fileSize: z.number().int().min(1).max(15 * 1024 * 1024),
  reportingPeriod: z.string().trim().min(2).max(150),
  units: z.string().trim().min(1).max(150),
  verifiedSource: z.string().trim().min(2).max(300),
});

export const createSubmissionSchema = z
  .object({
    title: z.string().trim().max(200).optional().default(''),
    description: z.string().trim().max(2000).optional().default(''),
    departmentUnit: z.string().trim().min(2).max(150).optional(),
    inChargeName: z.string().trim().min(2).max(120).optional(),
    designation: z.string().trim().min(2).max(120).optional(),
    designatedCategory: z.enum(DESIGNATED_PERSONS).optional(),
    reportingYear: z.coerce.number().int().min(2020).max(2100).default(2026),
    yearAtAGlance: z.string().trim().optional().default(''),
    validateUnitDetails: z.boolean().optional().default(false),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.validateUnitDetails &&
      !isWithinWordRange(
        data.yearAtAGlance,
        YEAR_AT_A_GLANCE_MIN_WORDS,
        YEAR_AT_A_GLANCE_MAX_WORDS,
      )
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['yearAtAGlance'],
        message: `Year Highlights - JAN 2026 - DEC 2026 must be between ${YEAR_AT_A_GLANCE_MIN_WORDS} and ${YEAR_AT_A_GLANCE_MAX_WORDS} words`,
      });
    }
  });

export const updateSubmissionSchema = z
  .object({
    title: z.string().trim().max(200).optional(),
    description: z.string().trim().max(2000).optional(),
    departmentUnit: z.string().trim().min(2).max(150).optional(),
    inChargeName: z.string().trim().min(2).max(120).optional(),
    designation: z.string().trim().min(2).max(120).optional(),
    designatedCategory: z.enum(DESIGNATED_PERSONS).optional(),
    reportingYear: z.coerce.number().int().min(2020).max(2100).optional(),
    yearAtAGlance: z.string().trim().optional(),
    validateUnitDetails: z.boolean().optional().default(false),
  })
  .strict()
  .refine(
    (data) =>
      ['title', 'description', 'departmentUnit', 'inChargeName', 'designation', 'designatedCategory', 'reportingYear', 'yearAtAGlance'].some(
        (key) => data[key] !== undefined,
      ),
    {
      message: 'At least one field must be provided for update',
    },
  )
  .superRefine((data, ctx) => {
    if (data.validateUnitDetails) {
      if (!data.departmentUnit || data.departmentUnit.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['departmentUnit'],
          message: 'Department / Unit Name is required',
        });
      }
      if (!data.inChargeName || data.inChargeName.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['inChargeName'],
          message: 'In-charge Name is required',
        });
      }
      if (!data.designation || data.designation.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['designation'],
          message: 'Designation is required',
        });
      }
      if (
        !isWithinWordRange(
          data.yearAtAGlance,
          YEAR_AT_A_GLANCE_MIN_WORDS,
          YEAR_AT_A_GLANCE_MAX_WORDS,
        )
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['yearAtAGlance'],
          message: `Year Highlights - JAN 2026 - DEC 2026 must be between ${YEAR_AT_A_GLANCE_MIN_WORDS} and ${YEAR_AT_A_GLANCE_MAX_WORDS} words`,
        });
      }
    }
  });

export const submitFinalSubmissionSchema = z
  .object({
    verificationConfirmed: z.literal(true, {
      errorMap: () => ({
        message:
          'You must confirm: "I confirm the information is verified and approved by the concerned Head / In-charge."',
      }),
    }),
    idempotencyKey: z.string().trim().max(120).optional(),
  })
  .strict();

export const reviewSubmissionSchema = z
  .object({
    newStatus: z.enum([
      SUBMISSION_STATUSES.APPROVED,
      SUBMISSION_STATUSES.REJECTED_BY_ADMIN,
      SUBMISSION_STATUSES.CHANGES_REQUESTED_BY_ADMIN,
      SUBMISSION_STATUSES.PUBLISHED,
      // Legacy decisions remain valid for older submissions.
      SUBMISSION_STATUSES.UNDER_REVIEW,
      SUBMISSION_STATUSES.CHANGES_REQUESTED,
      SUBMISSION_STATUSES.REJECTED,
    ]),
    remarks: z.string().trim().max(2000).optional().default(''),
  })
  .strict()
  .refine(
    (data) => {
      if (
        data.newStatus === SUBMISSION_STATUSES.CHANGES_REQUESTED ||
        data.newStatus === SUBMISSION_STATUSES.REJECTED ||
        data.newStatus === SUBMISSION_STATUSES.CHANGES_REQUESTED_BY_ADMIN ||
        data.newStatus === SUBMISSION_STATUSES.REJECTED_BY_ADMIN
      ) {
        return data.remarks.trim().length > 0;
      }
      return true;
    },
    {
      message: 'Remarks are required when requesting changes or rejecting a submission',
      path: ['remarks'],
    },
  );
