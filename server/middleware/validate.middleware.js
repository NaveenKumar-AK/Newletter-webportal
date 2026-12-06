import { ApiError } from '../utils/ApiError.js';

/**
 * Validates req.body, req.params, and/or req.query using Zod schemas.
 */
export function validateRequest({ body, params, query } = {}) {
  return (req, _res, next) => {
    const errors = [];

    const targets = [
      { key: 'body', schema: body, value: req.body },
      { key: 'params', schema: params, value: req.params },
      { key: 'query', schema: query, value: req.query },
    ];

    for (const { key, schema, value } of targets) {
      if (!schema) continue;
      const result = schema.safeParse(value);
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({
            location: key,
            field: issue.path.join('.') || key,
            message: issue.message,
          });
        }
      } else {
        req[key] = result.data;
      }
    }

    if (errors.length > 0) {
      return next(new ApiError(400, 'Request validation failed', errors));
    }

    return next();
  };
}
