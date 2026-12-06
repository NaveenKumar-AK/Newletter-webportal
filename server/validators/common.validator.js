import { z } from 'zod';

export const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ObjectId format');

export function idParamSchema(paramName = 'id') {
  return z.object({
    [paramName]: objectIdSchema,
  });
}
