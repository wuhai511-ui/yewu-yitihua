/**
 * AI 对话入口
 * POST /ai/query — Sanitize + DeepSeek LLM SQL 生成 + 执行
 */
import type { FastifyPluginAsync } from 'fastify';
import { sanitize, isInjection } from '../../utils/prompt-sanitizer.js';
import { ask, mockAsk } from '../../services/llm.js';

interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data: T;
}

function ok<T>(data: T): ApiResponse<T> {
  return { code: 0, message: 'success', data };
}

function err(code: number, message: string): ApiResponse<null> {
  return { code, message, data: null };
}

export const aiRoutes: FastifyPluginAsync = async (fastify) => {
  /** AI 自然语言查询 */
  fastify.post('/ai/query', async (request, reply) => {
    const body = request.body as Record<string, unknown>;
    const question = body.question as string;
    const merchantId = body.merchantId as string | undefined;

    // 参数校验
    if (!question || typeof question !== 'string') {
      return reply.status(400).send(err(1, 'question is required'));
    }

    // 第1步：Sanitize（移除模板注入 {$}、反引号、换行符等）
    const safeQuestion = sanitize(question);

    // 第2步：注入检测（检查 sanitize 后的内容是否含危险 SQL 关键词）
    // 注意：sanitize 已移除 {$} {{} ` 等模板注入字符
    if (isInjection(safeQuestion)) {
      return reply.status(400).send(err(1, 'Invalid input detected'));
    }

    // 判断是否使用真实 LLM（有 API Key）
    const useRealLLM = !!(process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY);

    try {
      const result = useRealLLM
        ? await ask(safeQuestion, merchantId ? { merchantId } : undefined)
        : await mockAsk(safeQuestion, merchantId ? { merchantId } : undefined);

      return ok({
        answer: result.answer,
        sql: result.sql,
        records: result.records ?? [],
        confidence: result.confidence,
        llm: useRealLLM ? 'deepseek' : 'mock',
      });
    } catch (error) {
      const message = (error as Error).message;
      fastify.log.error({ error }, 'LLM ask failed');
      return reply.status(500).send(err(2, `LLM error: ${message}`));
    }
  });

  /** LLM 健康检查 */
  fastify.get('/ai/health', async () => {
    const hasKey = !!(process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY);
    return ok({
      llmAvailable: hasKey,
      llm: hasKey ? 'deepseek' : 'mock',
      model: 'deepseek-chat',
    });
  });

  /** AI 分账解析 - 解析自然语言分账指令 */
  fastify.post('/ai/parse-split', async (request, reply) => {
    const body = request.body as Record<string, unknown>;
    const text = body.text as string;
    const merchantId = body.merchantId as string | undefined;

    // 参数校验
    if (!text || typeof text !== 'string') {
      return reply.status(400).send(err(1, 'text is required'));
    }

    // Sanitize 输入
    const safeText = sanitize(text);

    // 判断是否使用真实 LLM
    const useRealLLM = !!(process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY);

    try {
      // 构建分账解析 prompt
      const prompt = `你是一个分账规则解析助手。请解析以下分账指令，提取分账规则：

用户指令：${safeText}

请返回 JSON 格式的分账规则：
{
  "rules": [
    {
      "account": "账户名称",
      "ratio": 比例(小数，如0.3表示30%),
      "amount": 固定金额(分，可选),
      "type": "ratio/fix"
    }
  ],
  "description": "规则描述"
}

只返回 JSON，不返回其他内容。`;

      let result;
      if (useRealLLM) {
        const apiKey = process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY;
        const response = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: 'deepseek-chat',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.1,
          }),
        });

        if (!response.ok) {
          throw new Error(`LLM API error: ${response.status}`);
        }

        const data = await response.json() as { choices: Array<{ message: { content: string } }> };
        const content = data.choices[0]?.message?.content || '';
        
        // 尝试解析 JSON
        try {
          result = JSON.parse(content);
        } catch {
          // 如果不是有效 JSON，返回默认结构
          result = {
            rules: [],
            description: content,
          };
        }
      } else {
        // Mock 响应
        result = parseSplitMock(safeText);
      }

      return ok({
        success: true,
        rules: result.rules || [],
        description: result.description || '',
        llm: useRealLLM ? 'deepseek' : 'mock',
      });
    } catch (error) {
      const message = (error as Error).message;
      fastify.log.error({ error }, 'AI parse-split failed');
      return reply.status(500).send(err(2, `AI error: ${message}`));
    }
  });
};

/** Mock 分账解析（无 API Key 时使用） */
function parseSplitMock(text: string): { rules: Array<{ account: string; ratio: number; type: string }>; description: string } {
  const t = text.toLowerCase();
  
  // 简单规则匹配
  if (t.includes('平分') || t.includes('50%') || t.includes('一半')) {
    return {
      rules: [
        { account: '账户A', ratio: 0.5, type: 'ratio' },
        { account: '账户B', ratio: 0.5, type: 'ratio' },
      ],
      description: '按 50%:50% 比例平分',
    };
  }
  
  if (t.includes('3:7') || t.includes('三七')) {
    return {
      rules: [
        { account: '账户A', ratio: 0.3, type: 'ratio' },
        { account: '账户B', ratio: 0.7, type: 'ratio' },
      ],
      description: '按 30%:70% 比例分账',
    };
  }
  
  if (t.includes('手续费') || t.includes('扣费')) {
    return {
      rules: [
        { account: '手续费账户', ratio: 0.006, type: 'ratio' },
        { account: '主账户', ratio: 0.994, type: 'ratio' },
      ],
      description: '扣除 0.6% 手续费后入主账户',
    };
  }
  
  // 默认返回
  return {
    rules: [],
    description: '抱歉，无法解析分账指令。请尝试描述如"按50%:50%平分"或"扣除手续费后入主账户"',
  };
}
