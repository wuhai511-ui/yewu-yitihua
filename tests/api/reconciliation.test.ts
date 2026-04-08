import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import { reconciliationRoutes } from '../../src/api/routes/reconciliation.js';

function buildApp() {
  const app = Fastify();
  app.register(reconciliationRoutes, { prefix: '/api/v1' });
  return app;
}

describe('GET /api/v1/reconciliation/jobs', () => {
  it('returns job list', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/v1/reconciliation/jobs' });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(200);
    expect(body.code).toBe(0);
    expect(body.data).toBeInstanceOf(Array);
    expect(body.pagination).toBeDefined();
  });

  it('supports pagination', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/v1/reconciliation/jobs?page=2&pageSize=10' });
    const body = JSON.parse(res.payload);

    expect(body.pagination).toMatchObject({ page: 2, pageSize: 10 });
  });

  it('filters by status', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/v1/reconciliation/jobs?status=done' });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(200);
    expect(body.code).toBe(0);
    body.data.forEach((job: any) => expect(job.status).toBe('done'));
  });
});

describe('POST /api/v1/reconciliation/jobs', () => {
  it('triggers reconciliation job', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/reconciliation/jobs',
      payload: { date: '2026-04-05' },
    });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(200);
    expect(body.code).toBe(0);
    expect(body.data.job_id).toBeDefined();
    expect(body.data.status).toBeDefined();
  });

  it('accepts merchantId', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/reconciliation/jobs',
      payload: { date: '2026-04-05', merchantId: 'mch_001' },
    });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(200);
    expect(body.code).toBe(0);
  });

  it('rejects invalid date', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/reconciliation/jobs',
      payload: { date: 'invalid' },
    });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(400);
    expect(body.code).toBe(1);
  });
});

describe('GET /api/v1/reconciliation/diffs', () => {
  it('returns diff list', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/v1/reconciliation/diffs' });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(200);
    expect(body.code).toBe(0);
    expect(body.data).toBeInstanceOf(Array);
  });

  it('filters by checkDate', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/v1/reconciliation/diffs?checkDate=2026-04-05' });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(200);
    expect(body.code).toBe(0);
  });

  it('filters by status', async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/v1/reconciliation/diffs?status=pending' });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(200);
    body.data.forEach((diff: any) => expect(diff.status).toBe('pending'));
  });
});
