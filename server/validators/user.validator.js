import { z } from 'zod';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import { ACCOUNT_STATUSES } from '../constants/submissionStatus.js';

export const updateProfileSchema = z
  .object({
    departmentUnitName: z.string().trim().min(2).max(150).optional(),
    designatedCategory: z.enum(DESIGNATED_PERSONS).optional(),
    inChargeName: z.string().trim().min(2).max(120).optional(),
    designation: z.string().trim().min(2).max(120).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable profile field must be provided',
  });

export const adminUpdateUserStatusSchema = z
  .object({
    accountStatus: z.enum(Object.values(ACCOUNT_STATUSES)),
  })
  .strict();
