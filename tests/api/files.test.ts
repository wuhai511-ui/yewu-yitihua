import { describe, it, expect, beforeEach } from 'vitest';
import Fastify from 'fastify';
import { createFileRoutes } from '../../src/api/routes/file.js';
import { FileProcessor } from '../../src/services/file-processor.js';

const mockPool = {
  query: async () => ({ rows: [] }),
  connect: async () => ({ query: async () => ({ rows: [] }), release: () => {} }),
  end: async () => {},
};

function buildApp() {
  const app = Fastify();
  const processor = new FileProcessor(mockPool as any);
  app.register(createFileRoutes(processor), { prefix: '/api/v1' });
  return app;
}

describe('GET /api/v1/files', () => {
  it('returns empty list initially', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/v1/files' });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(200);
    expect(body.code).toBe(0);
    expect(body.data).toEqual([]);
    expect(body.pagination).toBeDefined();
    expect(body.pagination.total).toBe(0);
  });

  it('returns paginated list', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/v1/files?page=1&pageSize=10' });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(200);
    expect(body.code).toBe(0);
    expect(body.pagination).toMatchObject({ page: 1, pageSize: 10 });
  });

  it('filters by fileType', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/v1/files?fileType=JY' });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(200);
    expect(body.code).toBe(0);
  });
});

describe('POST /api/v1/files/upload', () => {
  it('rejects empty content', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/files/upload',
      payload: { content: '' },
    });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(400);
    expect(body.code).toBe(1);
  });

  it('accepts valid JY content', async () => {
    const app = buildApp();
    await app.ready();
    const content = 'trans_date\ttrans_time\tlakala_serial\tamount\n2026-04-06\t10:00:00\tJY001\t10000';
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/files/upload',
      payload: { filename: 'JY_20260406.txt', content },
    });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(200);
    expect(body.code).toBe(0);
    expect(body.data.file_id).toBeDefined();
    expect(body.data.records).toBeGreaterThanOrEqual(0);
  });

  it('uses ApiResponse format', async () => {
    const app = buildApp();
    await app.ready();
    const content = 'trans_date\ttrans_time\tlakala_serial\tamount\n2026-04-06\t10:00:00\tJY002\t5000';
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/files/upload',
      payload: { filename: 'JY_test.txt', content },
    });
    const body = JSON.parse(res.payload);

    expect(body).toHaveProperty('code');
    expect(body).toHaveProperty('message');
    expect(body).toHaveProperty('data');
  });
});

describe('GET /api/v1/files/:id', () => {
  it('returns 404 for unknown id', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/v1/files/unknown-id' });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(404);
    expect(body.code).toBe(4);
  });
});
