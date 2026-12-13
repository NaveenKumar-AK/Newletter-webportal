import { z } from 'zod';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import {
  CAPTION_MAX_WORDS,
  CAPTION_MIN_WORDS,
  YEAR_AT_A_GLANCE_MAX_WORDS,
  YEAR_AT_A_GLANCE_MIN_WORDS,
  countWords,
} from '../utils/wordCount.js';

const validDateStringSchema = z
  .string()
  .trim()
  .min(1, 'Date is required')
  .refine((val) => {
    const parsed = new Date(val);
    if (Number.isNaN(parsed.getTime())) return false;
    const year = parsed.getUTCFullYear();
    return year >= 2020 && year <= 2030;
  }, 'Please enter a valid date between 2020 and 2030');

export const unitDetailsSchema = z.object({
  title: z.string().trim().max(200).optional().default(''),
  description: z.string().trim().max(2000).optional().default(''),
  departmentUnit: z
    .string()
    .trim()
    .min(2, 'Department / Unit Name is required (minimum 2 characters)')
    .max(150, 'Department / Unit Name cannot exceed 150 characters'),
  inChargeName: z
    .string()
    .trim()
    .min(2, 'In-charge Name is required (minimum 2 characters)')
    .max(120, 'In-charge Name cannot exceed 120 characters'),
  designation: z
    .string()
    .trim()
    .min(2, 'Designation is required (minimum 2 characters)')
    .max(120, 'Designation cannot exceed 120 characters'),
  designatedCategory: z.enum(DESIGNATED_PERSONS, {
    errorMap: () => ({ message: 'Select a valid designated category' }),
  }),
  reportingYear: z.coerce.number().int().min(2020).max(2100).default(2026),
  yearAtAGlance: z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      const words = countWords(value);
      if (words < YEAR_AT_A_GLANCE_MIN_WORDS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Year Highlights - JAN 2026 - DEC 2026 must be at least ${YEAR_AT_A_GLANCE_MIN_WORDS} words (currently ${words} words).`,
        });
      } else if (words > YEAR_AT_A_GLANCE_MAX_WORDS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Year Highlights - JAN 2026 - DEC 2026 cannot exceed ${YEAR_AT_A_GLANCE_MAX_WORDS} words (currently ${words} words).`,
        });
      }
    }),
});

export const eventFormSchema = z.object({
  date: validDateStringSchema,
  title: z
    .string()
    .trim()
    .min(2, 'Event Title is required (minimum 2 characters)')
    .max(200, 'Event Title cannot exceed 200 characters'),
  venue: z
    .string()
    .trim()
    .min(2, 'Venue is required (minimum 2 characters)')
    .max(200, 'Venue cannot exceed 200 characters'),
  organisingInstitution: z
    .string()
    .trim()
    .min(2, 'Organising Institution is required')
    .max(200, 'Organising Institution cannot exceed 200 characters'),
  keyPersons: z
    .string()
    .trim()
    .min(2, 'Key Persons is required')
    .max(500, 'Key Persons cannot exceed 500 characters'),
  designations: z
    .string()
    .trim()
    .min(2, 'Designations is required')
    .max(500, 'Designations cannot exceed 500 characters'),
  participantsBeneficiaries: z
    .string()
    .trim()
    .min(1, 'Participants / Beneficiaries is required')
    .max(200, 'Participants / Beneficiaries cannot exceed 200 characters'),
  outcome: z
    .string()
    .trim()
    .min(2, 'Outcome is required (minimum 2 characters)')
    .max(1000, 'Outcome cannot exceed 1000 characters'),
});

export const ACHIEVEMENT_CATEGORIES = [
  'Student Achievement',
  'Faculty Achievement',
  'Participation / Workshop / Training',
  'Institutional / Departmental Activity',
  'Research / Patent / Publication',
  'Outreach / Extension Activity',
  'Award / Recognition',
  'Other',
];

export const achievementFormSchema = z.object({
  achievementTitle: z
    .string()
    .trim()
    .min(2, 'Achievement / Activity Title is required (minimum 2 characters)')
    .max(200, 'Achievement / Activity Title cannot exceed 200 characters'),
  dateOrPeriod: z
    .string()
    .trim()
    .min(1, 'Date or Reporting Period is required')
    .max(150, 'Date or Reporting Period cannot exceed 150 characters'),
  description: z
    .string()
    .trim()
    .min(2, 'Description / Details is required (minimum 2 characters)')
    .max(1500, 'Description / Details cannot exceed 1500 characters'),
  achievementCategory: z.string().trim().max(150).optional().default(''),
  studentsParticipated: z.string().trim().max(100).optional().default(''),
  facultyParticipated: z.string().trim().max(100).optional().default(''),
  participantsBeneficiaries: z.string().trim().max(200).optional().default(''),
  organisedBy: z.string().trim().max(200).optional().default(''),
  awardingInstitution: z.string().trim().max(200).optional().default(''),
  awardRecognitionDetails: z.string().trim().max(300).optional().default(''),
  rankPosition: z.string().trim().max(150).optional().default(''),
  prizeDetails: z.string().trim().max(200).optional().default(''),
  place: z.string().trim().max(150).optional().default(''),
  keyPersons: z.string().trim().max(300).optional().default(''),
  additionalRemarks: z.string().trim().max(500).optional().default(''),
});

export const eventPhotographFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Photograph Title is required (minimum 2 characters)')
    .max(200, 'Photograph Title cannot exceed 200 characters'),
});

export const photographFormSchema = z.object({
  date: validDateStringSchema,
  title: z
    .string()
    .trim()
    .min(2, 'Photograph Title is required (minimum 2 characters)')
    .max(200, 'Photograph Title cannot exceed 200 characters'),
  venue: z
    .string()
    .trim()
    .min(2, 'Venue is required (minimum 2 characters)')
    .max(200, 'Venue cannot exceed 200 characters'),
  namesAndDesignations: z
    .string()
    .trim()
    .min(2, 'Names and Designations are required')
    .max(500, 'Names and Designations cannot exceed 500 characters'),
  significance: z
    .string()
    .trim()
    .min(2, 'Significance is required')
    .max(500, 'Significance cannot exceed 500 characters'),
  caption: z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      const words = countWords(value);
      if (words < CAPTION_MIN_WORDS || words > CAPTION_MAX_WORDS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Please provide a caption containing ${CAPTION_MIN_WORDS}–${CAPTION_MAX_WORDS} words (currently ${words} words).`,
        });
      }
    }),
});

export const CHART_TYPE_OPTIONS = ['Bar Chart', 'Line Graph', 'Pie / Doughnut Chart'];

export const ACHIEVEMENT_CHART_TOPICS = [
  'Student participation',
  'Faculty participation',
  'Programme attendance',
  'Department achievements',
  'Research activities',
  'Other relevant institutional statistics',
];

export const chartEntryFormSchema = z.object({
  chartType: z
    .enum(CHART_TYPE_OPTIONS, {
      errorMap: () => ({ message: 'Select a valid chart type' }),
    })
    .optional()
    .default('Bar Chart'),
  chartCategory: z.string().trim().max(150).optional().default(''),
  chartTitle: z.string().trim().max(200).optional().default(''),
  reportingPeriod: z.string().trim().max(150).optional().default(''),
  verifiedSource: z.string().trim().max(250).optional().default(''),
  oneLineTakeaway: z.string().trim().max(300).optional().default(''),
});
