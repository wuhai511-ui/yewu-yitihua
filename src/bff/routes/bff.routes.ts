import type { FastifyPluginAsync } from 'fastify';

export const createBffRoutes: FastifyPluginAsync = async (fastify) => {
  // 钱账通文件接收（暂未实现）
  fastify.post('/bff/files/ingest', async (request, reply) => {
    return reply.status(501).send({ code: 1, message: 'Not implemented yet' });
  });
};
