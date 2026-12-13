import { z } from 'zod';

export const sectorReviewSchema = z
  .object({
    action: z.enum(['START_REVIEW', 'SAVE_DRAFT', 'VERIFY', 'REQUEST_USER_CHANGES', 'REJECT']),
    remarks: z.string().trim().max(2000).optional().default(''),
  })
  .strict()
  .refine(
    ({ action, remarks }) =>
      !['REQUEST_USER_CHANGES', 'REJECT'].includes(action) || remarks.trim().length > 0,
    {
      message: 'A reason is required when requesting changes or rejecting a submission',
      path: ['remarks'],
    },
  );

export const sectorSubmissionUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(2000).optional(),
    departmentUnit: z.string().trim().min(2).max(150).optional(),
    inChargeName: z.string().trim().min(2).max(120).optional(),
    designation: z.string().trim().min(2).max(120).optional(),
    reportingYear: z.coerce.number().int().min(2020).max(2100).optional(),
    yearAtAGlance: z.string().trim().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one editable submission field',
  });
