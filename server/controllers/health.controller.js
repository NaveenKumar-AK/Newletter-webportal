import { getDatabaseStatus } from '../config/db.js';
import { DESIGNATED_PERSONS } from '../constants/categories.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/health
 * Returns API liveness, service readiness metadata, and designated categories count.
 */
export function getHealthStatus(_req, res) {
  const db = getDatabaseStatus();

  return sendSuccess(res, {
    message: 'TCE Annual Newsletter 2026 API is operational',
    data: {
      service: 'tce-newsletter-2026-api',
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: db,
      fileStorage: 'mongodb-gridfs',
      fileStorageReady: db.connected,
      categoriesCount: DESIGNATED_PERSONS.length,
    },
  });
}

/**
 * GET /api/health/categories
 * Exposes the official designated person categories for client consumption.
 */
export function getDesignatedCategories(_req, res) {
  return sendSuccess(res, {
    message: 'Designated person categories retrieved',
    data: {
      categories: DESIGNATED_PERSONS,
    },
  });
}
