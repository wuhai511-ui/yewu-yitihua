import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer } from '../../src/api/index.js';

describe('API Server', () => {
  let fastify: Awaited<ReturnType<typeof createServer>>;

  beforeAll(async () => {
    fastify = await createServer();
    await fastify.ready();
  });

  afterAll(async () => {
    await fastify.close();
  });

  describe('Health Routes', () => {
    it('GET /api/v1/health should return ok', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/v1/health',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.status).toBe('ok');
      expect(body.version).toBe('1.0.0');
    });

    it('GET /api/v1/ready should return ready', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/v1/ready',
      });

      expect(response.statusCode).toBe(200);
    });
  });

  describe('File Routes', () => {
    it('POST /api/v1/files/upload should accept file', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/v1/files/upload',
        payload: {
          filename: 'JY_20240115.txt',
          content: `trans_date\ttrans_time\tlakala_serial\tamount\n20240115\t103000\tLAKALA001\t10000`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.code).toBe(0);
    });

    it('GET /api/v1/files should return list', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/api/v1/files',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.code).toBe(0);
    });
  });

  describe('Reconciliation Routes', () => {
    it('POST /api/v1/reconciliation/jobs should trigger job', async () => {
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/v1/reconciliation/jobs',
        payload: {
          date: '2026-04-05',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.code).toBe(0);
      expect(body.data.job_id).toBeDefined();
    });
  });
});
