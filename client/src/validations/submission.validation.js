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
          message: `Year at a Glance must be at least ${YEAR_AT_A_GLANCE_MIN_WORDS} words (currently ${words} words).`,
        });
      } else if (words > YEAR_AT_A_GLANCE_MAX_WORDS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Year at a Glance cannot exceed ${YEAR_AT_A_GLANCE_MAX_WORDS} words (currently ${words} words).`,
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

export const achievementFormSchema = z.object({
  achievementTitle: z
    .string()
    .trim()
    .min(2, 'Achievement Title is required (minimum 2 characters)')
    .max(200, 'Achievement Title cannot exceed 200 characters'),
  date: validDateStringSchema,
  recipientName: z
    .string()
    .trim()
    .min(2, 'Recipient Name is required')
    .max(150, 'Recipient Name cannot exceed 150 characters'),
  designation: z
    .string()
    .trim()
    .min(2, 'Designation is required')
    .max(150, 'Designation cannot exceed 150 characters'),
  awardingInstitution: z
    .string()
    .trim()
    .min(2, 'Awarding Institution / Body is required')
    .max(200, 'Awarding Institution / Body cannot exceed 200 characters'),
  rankPrize: z
    .string()
    .trim()
    .min(1, 'Rank / Prize is required')
    .max(150, 'Rank / Prize cannot exceed 150 characters'),
  place: z
    .string()
    .trim()
    .min(2, 'Place is required')
    .max(150, 'Place cannot exceed 150 characters'),
  description: z
    .string()
    .trim()
    .min(2, 'Achievement Description is required')
    .max(1500, 'Achievement Description cannot exceed 1500 characters'),
});

export const photographFormSchema = z.object({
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

export const SUGGESTED_INDICATORS = [
  'Workshops / Guest Lectures',
  'Publications / Patents',
  'Student Achievements',
  'Research Grants',
];

export const statisticalRowFormSchema = z.object({
  tableTitle: z.string().trim().min(2, 'Table Title is required').max(200),
  reportingPeriod: z.string().trim().min(2, 'Reporting Period is required').max(150),
  indicator: z.string().trim().min(2, 'Indicator is required').max(150),
  value: z.string().trim().min(1, 'Value is required').max(100),
  unit: z.string().trim().min(1, 'Unit is required').max(100),
  verifiedSource: z.string().trim().min(2, 'Verified Source is required').max(250),
});

export const chartEntryFormSchema = z.object({
  chartType: z.enum(CHART_TYPE_OPTIONS, {
    errorMap: () => ({ message: 'Select a valid chart type' }),
  }),
  chartTitle: z.string().trim().min(2, 'Chart Title is required').max(200),
  reportingPeriod: z.string().trim().min(2, 'Reporting Period is required').max(150),
  units: z.string().trim().min(1, 'Units are required').max(150),
  legend: z.string().trim().max(300).optional().default(''),
  verifiedSource: z.string().trim().min(2, 'Verified Source is required').max(250),
  oneLineTakeaway: z.string().trim().min(4, 'One-line takeaway is required').max(300),
});
