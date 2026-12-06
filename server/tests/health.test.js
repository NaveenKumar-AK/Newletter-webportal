import { describe, expect, it } from 'vitest';
import request from 'supertest';
import express from 'express';
import { createApp } from '../app.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { sanitizeRequest } from '../middleware/sanitize.js';
import { loadEnv } from '../config/env.js';
import { DESIGNATED_PERSONS } from '../constants/categories.js';

describe('Module 01: Core API Infrastructure & Security', () => {
  const app = createApp({ rateLimiter: null });

  it('GET /api/health returns operational status and metadata without exposing secrets', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('tce-newsletter-2026-api');
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.categoriesCount).toBe(18);
    expect(res.body.data.database).toHaveProperty('state');
    expect(JSON.stringify(res.body)).not.toContain('JWT_SECRET');
    expect(JSON.stringify(res.body)).not.toContain('CLOUDINARY_API_SECRET');
  });

  it('GET /api/health/categories returns the 18 designated person categories', async () => {
    const res = await request(app).get('/api/health/categories');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.categories).toEqual(DESIGNATED_PERSONS);
    expect(res.body.data.categories).toContain('Registrar');
    expect(res.body.data.categories).toContain('PED');
  });

  it('sets security headers via helmet and disables x-powered-by', async () => {
    const res = await request(app).get('/api/health');

    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('allows configured client origin and rejects untrusted origins via CORS', async () => {
    const allowed = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const blocked = await request(app)
      .get('/api/health')
      .set('Origin', 'https://untrusted.example.com');
    expect(blocked.status).toBe(403);
    expect(blocked.body.success).toBe(false);
  });

  it('returns standardized 404 JSON payload for unknown routes', async () => {
    const res = await request(app).get('/api/unknown-endpoint');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      message: 'Route not found: GET /api/unknown-endpoint',
      errors: [],
    });
  });

  it('enforces rate limiting when limit is exceeded', async () => {
    const strictApp = createApp({
      rateLimiter: createRateLimiter({ windowMs: 60000, max: 2 }),
    });

    const first = await request(strictApp).get('/api/health');
    const second = await request(strictApp).get('/api/health');
    const third = await request(strictApp).get('/api/health');

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
    expect(third.body.success).toBe(false);
  });

  it('sanitizes MongoDB operator keys and script tags from request payloads', async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.use(sanitizeRequest);
    testApp.post('/echo', (req, res) => res.json(req.body));

    const res = await request(testApp)
      .post('/echo')
      .send({
        name: '  <script>alert(1)</script>CSE Dept  ',
        $gt: '',
        nested: { 'user.role': 'ADMIN', title: 'Annual Report' },
      });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      name: 'alert(1)CSE Dept',
      nested: { title: 'Annual Report' },
    });
  });

  it('requires critical secrets when NODE_ENV is production', () => {
    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        PORT: '5000',
      }),
    ).toThrow(/Missing required production environment variables/);
  });
});
