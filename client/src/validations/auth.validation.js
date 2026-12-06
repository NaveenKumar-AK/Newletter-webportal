import { z } from 'zod';
import { DESIGNATED_PERSONS } from '../constants/categories.js';

export const PASSWORD_STRENGTH_MESSAGE =
  'Password must be 8–128 characters and include uppercase, lowercase, a number, and a special character.';

export function isStrongPassword(password) {
  if (typeof password !== 'string') return false;
  if (password.length < 8 || password.length > 128) return false;
  return (
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

export const loginFormSchema = z.object({
  officialEmail: z
    .string()
    .trim()
    .min(1, 'Email address is required')
    .email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(false),
});

export const registerFormSchema = z
  .object({
    departmentUnitName: z
      .string()
      .trim()
      .min(2, 'Department / Unit Name must be at least 2 characters')
      .max(150, 'Department / Unit Name cannot exceed 150 characters'),
    designatedCategory: z.enum(DESIGNATED_PERSONS, {
      errorMap: () => ({ message: 'Please select a designated category' }),
    }),
    inChargeName: z
      .string()
      .trim()
      .min(2, 'In-charge Name must be at least 2 characters')
      .max(120, 'In-charge Name cannot exceed 120 characters'),
    officialEmail: z
      .string()
      .trim()
      .min(1, 'Official Email Address is required')
      .email('Please enter a valid official email address'),
    designation: z
      .string()
      .trim()
      .min(2, 'Designation must be at least 2 characters')
      .max(120, 'Designation cannot exceed 120 characters'),
    password: z
      .string()
      .refine(isStrongPassword, { message: PASSWORD_STRENGTH_MESSAGE }),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Confirm Password must match Password',
    path: ['confirmPassword'],
  });

export const forgotPasswordFormSchema = z.object({
  officialEmail: z
    .string()
    .trim()
    .min(1, 'Official Email Address is required')
    .email('Please enter a valid email address'),
});

export const resetPasswordFormSchema = z
  .object({
    newPassword: z
      .string()
      .refine(isStrongPassword, { message: PASSWORD_STRENGTH_MESSAGE }),
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Confirm Password must match New Password',
    path: ['confirmPassword'],
  });
