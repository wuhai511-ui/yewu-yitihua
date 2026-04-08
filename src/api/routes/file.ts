/**
 * 文件管理 API
 * POST /files/upload   — multipart 上传
 * POST /files/ingest   — 第三方系统推送二进制
 * GET  /files          — 列表（支持分页、fileType过滤）
 * GET  /files/:id       — 详情
 * GET  /files/:id/records — 查看某文件解析出的记录
 */
import type { FastifyPluginAsync } from 'fastify';
import { FileProcessor } from '../../services/file-processor.js';
import { guessFileType } from '../../services/file-processor.js';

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

export function createFileRoutes(processor: FileProcessor): FastifyPluginAsync {
  return async (fastify) => {
    /** 上传文件（multipart/form-data） */
    fastify.post('/files/upload', async (request, reply) => {
      const body = request.body as Record<string, unknown>;

      let content: string;
      let filename: string;

      const file = body.file as Record<string, unknown> | string | undefined;
      if (file) {
        content =
          typeof file === 'string'
            ? file
            : typeof (file as Record<string, unknown>).content === 'string'
            ? String((file as Record<string, unknown>).content)
            : Buffer.isBuffer((file as Record<string, unknown>).content)
            ? Buffer.from((file as Record<string, unknown>).content as Buffer).toString('utf-8')
            : '';
        filename =
          typeof file === 'string'
            ? String(body.filename || 'uploaded.txt')
            : String((file as Record<string, unknown>).filename || body.filename || 'uploaded.txt');
      } else {
        content = typeof body.content === 'string' ? body.content : '';
        filename = String(body.filename || body.file_name || body.name || 'uploaded.txt');
      }

      if (!content) {
        return reply.status(400).send(err(1, 'No content provided'));
      }

      const result = await processor.processBuffer(content, filename, 'upload');

      if (!result.success) {
        return reply.status(400).send(err(2, result.error || 'Process failed'));
      }

      return ok({ file_id: result.fileId, records: result.records, type: result.type });
    });

    /** 第三方系统推送文件二进制 */
    fastify.post('/files/ingest', async (request, reply) => {
      const body = request.body as Record<string, unknown>;

      if (!body.content && !body.file && !body.data) {
        return reply.status(400).send(err(1, 'No content provided'));
      }

      const content =
        typeof body.content === 'string'
          ? String(body.content)
          : Buffer.isBuffer(body.content)
          ? body.content.toString('utf-8')
          : Buffer.isBuffer(body.file)
          ? body.file.toString('utf-8')
          : Buffer.isBuffer(body.data)
          ? body.data.toString('utf-8')
          : typeof body.file === 'string'
          ? String(body.file)
          : '';

      const filename = String(body.filename || body.name || body.file_name || 'ingest.dat');
      const source = String(body.source || 'api');

      if (source !== 'sftp' && source !== 'upload' && source !== 'api') {
        return reply.status(400).send(err(3, 'Invalid source'));
      }

      const result = await processor.processBuffer(content, filename, source as 'sftp' | 'upload' | 'api');

      if (!result.success) {
        return reply.status(400).send(err(2, result.error || 'Process failed'));
      }

      return ok({ file_id: result.fileId, records: result.records, type: result.type });
    });

    /** 文件列表 */
    fastify.get('/files', async (request) => {
      const query = request.query as Record<string, unknown>;
      const page = Math.max(1, Number(query.page || 1));
      const pageSize = Math.min(100, Math.max(1, Number(query.pageSize || 20)));
      const fileType = query.fileType as string | undefined;

      // 从 processor 中查询文件记录（使用 mockPool 返回空列表）
      const files = processor.listFiles({ page, pageSize, fileType });
      const total = files.length; // mock 时返回实际数量

      return ok(files as unknown[], { page, pageSize, total });
    });

    /** 文件详情 */
    fastify.get('/files/:id', async (request, reply) => {
      const { id } = request.params as { id: string };
      const file = processor.getFile(id);

      if (!file) {
        return reply.status(404).send(err(4, 'File not found'));
      }

      return ok(file);
    });

    /** 查看某文件解析出的记录 */
    fastify.get('/files/:id/records', async (request, reply) => {
      const { id } = request.params as { id: string };
      const query = request.query as Record<string, unknown>;
      const page = Math.max(1, Number(query.page || 1));
      const pageSize = Math.min(100, Math.max(1, Number(query.pageSize || 20)));

      const records = processor.getFileRecords(id, { page, pageSize });

      if (records === null) {
        return reply.status(404).send(err(4, 'File not found'));
      }

      return ok(records as unknown[], { page, pageSize, total: records.length });
    });

    /** 获取文件类型（诊断用） */
    fastify.get('/files/guess', async (request) => {
      const { filename } = request.query as { filename?: string };
      if (!filename) {
        return err(1, 'filename required');
      }
      const type = guessFileType(filename);
      return ok({ filename, guess: type });
    });
  };
}
