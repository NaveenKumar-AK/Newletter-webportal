import { z } from 'zod';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import { ROLES } from '../constants/submissionStatus.js';
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from '../utils/passwordPolicy.js';

const strongPasswordSchema = z
  .string()
  .refine(isStrongPassword, { message: PASSWORD_POLICY_MESSAGE });

export const registerSchema = z
  .object({
    departmentUnitName: z.string().trim().min(2).max(150),
    designatedCategory: z.enum(DESIGNATED_PERSONS, {
      errorMap: () => ({ message: 'Select a valid designated person category' }),
    }),
    inChargeName: z.string().trim().min(2).max(120),
    designation: z.string().trim().min(2).max(120),
    officialEmail: z.string().trim().email('Valid official email is required').toLowerCase(),
    password: strongPasswordSchema,
    confirmPassword: z.string().optional(),
  })
  .strict()
  .refine(
    (data) => data.confirmPassword === undefined || data.password === data.confirmPassword,
    {
      message: 'Confirm Password must match Password',
      path: ['confirmPassword'],
    },
  );

export const loginSchema = z
  .object({
    officialEmail: z.string().trim().email('Valid official email is required').toLowerCase(),
    password: z.string().min(1, 'Password is required'),
    rememberMe: z.boolean().optional().default(false),
    portalRole: z.enum([ROLES.USER, ROLES.SECTOR_ADMIN, ROLES.ADMIN]).optional(),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    officialEmail: z.string().trim().email('Valid official email is required').toLowerCase(),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(32, 'Invalid reset token'),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().optional(),
  })
  .strict()
  .refine(
    (data) => data.confirmPassword === undefined || data.newPassword === data.confirmPassword,
    {
      message: 'Confirm Password must match New Password',
      path: ['confirmPassword'],
    },
  );
