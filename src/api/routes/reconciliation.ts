/**
 * 对账 API
 * GET  /reconciliation/jobs        — 对账任务列表
 * POST /reconciliation/jobs        — 手动触发对账
 * GET  /reconciliation/jobs/:id    — 对账结果详情
 * GET  /reconciliation/diffs      — 差异列表（支持按日期、商户、状态过滤）
 * GET  /reconciliation/diffs/:id   — 差异详情
 */
import type { FastifyPluginAsync } from 'fastify';

interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data: T;
  pagination?: { page: number; pageSize: number; total: number };
}

function ok<T>(data: T, pagination?: ApiResponse<T>['pagination']): ApiResponse<T> {
  return { code: 0, message: 'success', data, pagination };
}

function err(code: number, message: string) {
  return { code, message, data: null as unknown };
}

interface ReconJob {
  id: string;
  date: string;
  status: 'pending' | 'running' | 'done' | 'error';
  merchantId?: string;
  stats: { total: number; match: number; mismatch: number; missing: number };
  createdAt: string;
}

interface ReconDiff {
  id: string;
  jobId: string;
  checkDate: string;
  diffType: 'amount_mismatch' | 'missing_in_settlement' | 'missing_in_transaction';
  jySerial?: string;
  jsSerial?: string;
  jyAmount?: number;
  jsAmount?: number;
  diffAmount?: number;
  status: 'pending' | 'resolved';
  merchantId?: string;
}

/** 内存中的对账任务（mock） */
const jobs = new Map<string, ReconJob>();
/** 内存中的差异记录（mock） */
const diffs = new Map<string, ReconDiff>();

export const reconciliationRoutes: FastifyPluginAsync = async (fastify) => {
  /** 对账任务列表 */
  fastify.get('/reconciliation/jobs', async (request) => {
    const query = request.query as Record<string, unknown>;
    const page = Math.max(1, Number(query.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize || 20)));
    const status = query.status as string | undefined;
    const merchantId = query.merchantId as string | undefined;

    let list = Array.from(jobs.values());
    if (status) list = list.filter((j) => j.status === status);
    if (merchantId) list = list.filter((j) => j.merchantId === merchantId);

    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const total = list.length;
    const start = (page - 1) * pageSize;
    const items = list.slice(start, start + pageSize);

    return ok(items as unknown[], { page, pageSize, total });
  });

  /** 手动触发对账 */
  fastify.post('/reconciliation/jobs', async (request, reply) => {
    const body = request.body as Record<string, unknown>;
    const date = body.date as string;
    const merchantId = body.merchantId as string | undefined;

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return reply.status(400).send(err(1, 'Invalid date format, expected YYYY-MM-DD'));
    }

    const id = `job_${date}_${Date.now()}`;
    const job: ReconJob = {
      id,
      date,
      status: 'done', // mock: 直接完成
      merchantId,
      stats: { total: 0, match: 0, mismatch: 0, missing: 0 },
      createdAt: new Date().toISOString(),
    };
    jobs.set(id, job);

    // 同步创建一条 mock 差异记录（方便测试）
    const diffId = `diff_${id}`;
    const diff: ReconDiff = {
      id: diffId,
      jobId: id,
      checkDate: date,
      diffType: 'amount_mismatch',
      jySerial: 'JY001',
      jsSerial: 'JS001',
      jyAmount: 10000,
      jsAmount: 9900,
      diffAmount: 100,
      status: 'pending',
      merchantId,
    };
    diffs.set(diffId, diff);
    job.stats = { total: 1, match: 0, mismatch: 1, missing: 0 };

    return ok({ job_id: id, status: job.status, stats: job.stats });
  });

  /** 对账结果详情 */
  fastify.get('/reconciliation/jobs/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const job = jobs.get(id);

    if (!job) {
      return reply.status(404).send(err(4, 'Job not found'));
    }

    const jobDiffs = Array.from(diffs.values()).filter((d) => d.jobId === id);
    return ok({ ...job, diffs: jobDiffs });
  });

  /** 差异列表 */
  fastify.get('/reconciliation/diffs', async (request) => {
    const query = request.query as Record<string, unknown>;
    const page = Math.max(1, Number(query.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize || 20)));
    const checkDate = query.checkDate as string | undefined;
    const merchantId = query.merchantId as string | undefined;
    const status = query.status as string | undefined;

    let list = Array.from(diffs.values());
    if (checkDate) list = list.filter((d) => d.checkDate === checkDate);
    if (merchantId) list = list.filter((d) => d.merchantId === merchantId);
    if (status) list = list.filter((d) => d.status === status);

    list.sort((a, b) => b.checkDate.localeCompare(a.checkDate));

    const total = list.length;
    const start = (page - 1) * pageSize;
    const items = list.slice(start, start + pageSize);

    return ok(items as unknown[], { page, pageSize, total });
  });

  /** 差异详情 */
  fastify.get('/reconciliation/diffs/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const diff = diffs.get(id);

    if (!diff) {
      return reply.status(404).send(err(4, 'Diff not found'));
    }

    return ok(diff);
  });
};
