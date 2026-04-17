# BFF 与业务后台拆分实现计划

**目标：** 将钱账通 BFF 层和业务后台分离，独立目录结构、路由前缀、数据访问层

**架构：**
- BFF 层：`src/bff/` — 对接钱账通，接收文件、格式转换
- 业务后台：`src/business/` — 路由、服务、数据访问
- 数据访问：统一经由 Repository 层

**技术栈：** Node.js + Fastify + Prisma + TypeScript

---

## 文件结构

```
src/
├── bff/                          # 新增 BFF 层
│   ├── routes/
│   │   └── bff.routes.ts        # BFF 路由
│   ├── adapters/
│   │   └── qzt.adapter.ts      # 钱账通格式转换
│   └── services/
│       └── bff-file.service.ts  # BFF 文件处理
│
├── business/                      # 迁移后业务后台
│   ├── routes/                    # 路由
│   │   ├── auth.ts               # 迁移自 src/api/routes/auth.ts
│   │   ├── user.ts               # 迁移自 src/api/routes/user.ts
│   │   ├── merchant.ts           # 迁移自 src/api/routes/merchant.ts
│   │   ├── transaction.ts        # 迁移自 src/api/routes/transaction.ts
│   │   ├── file.ts               # 迁移自 src/api/routes/file.ts
│   │   ├── invoice.ts            # 迁移自 src/api/routes/invoice.ts
│   │   ├── reconciliation.ts     # 迁移自 src/api/routes/reconciliation.ts
│   │   ├── template.ts           # 迁移自 src/api/routes/template.ts
│   │   └── ai.ts                 # 迁移自 src/api/routes/ai.ts
│   ├── services/
│   │   ├── file-processor.ts    # 迁移自 src/services/file-processor.ts
│   │   ├── reconciliation.ts     # 迁移自 src/services/reconciliation.ts
│   │   ├── llm.ts                # 迁移自 src/services/llm.ts
│   │   └── invoice-ocr.ts        # 迁移自 src/services/invoice-ocr.ts
│   └── repositories/              # 新增数据访问层
│       ├── merchant.repo.ts
│       ├── transaction.repo.ts
│       ├── settlement.repo.ts
│       └── invoice.repo.ts
│
└── shared/                        # 共用
    ├── db/
    │   └── pool.ts               # 迁移自 src/db/pool.ts
    └── types/
        └── database.ts           # 迁移自 src/types/database.ts
```

---

## 任务 1：创建 BFF 层骨架

**文件：**
- 创建：`src/bff/routes/bff.routes.ts`（骨架，暂返回 501）

```typescript
import type { FastifyPluginAsync } from 'fastify';

export const createBffRoutes: FastifyPluginAsync = async (fastify) => {
  // 钱账通文件接收
  fastify.post('/bff/files/ingest', async (request, reply) => {
    return reply.status(501).send({ code: 1, message: 'Not implemented yet' });
  });
};
```

- [ ] **步骤 1：创建 `src/bff/routes/` 目录**

```bash
mkdir -p src/bff/routes src/bff/adapters src/bff/services
```

- [ ] **步骤 2：创建 `src/bff/routes/bff.routes.ts` 骨架**

```typescript
import type { FastifyPluginAsync } from 'fastify';

export const createBffRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post('/bff/files/ingest', async (request, reply) => {
    return reply.status(501).send({ code: 1, message: 'Not implemented yet' });
  });
};
```

- [ ] **步骤 3：在 `src/api/index.ts` 注册 BFF 路由**

修改 `src/api/index.ts`：
```typescript
import { createBffRoutes } from '../bff/routes/bff.routes.js';

// 在路由注册部分添加：
await fastify.register(createBffRoutes, { prefix });
```

- [ ] **步骤 4：验证骨架编译通过**

```bash
cd /home/admin/.openclaw/workspace-dev/业财一体化-mvp && npm run build
```

预期：编译成功

- [ ] **步骤 5：验证 501 响应**

```bash
curl -X POST http://localhost:3000/api/v1/bff/files/ingest -d '{}'
```

预期：`{"code":1,"message":"Not implemented yet"}`

- [ ] **步骤 6：Commit**

```bash
git add src/bff/ src/api/index.ts
git commit -m "feat(bff): add BFF layer skeleton with 501 placeholder"
```

---

## 任务 2：创建 Business 层骨架并迁移路由

**文件：**
- 创建：`src/business/routes/auth.ts`（迁移自 `src/api/routes/auth.ts`）
- 创建：`src/business/routes/user.ts`（迁移自 `src/api/routes/user.ts`）
- 创建：`src/business/routes/merchant.ts`（迁移自 `src/api/routes/merchant.ts`）
- 创建：`src/business/routes/transaction.ts`（迁移自 `src/api/routes/transaction.ts`）
- 创建：`src/business/routes/file.ts`（迁移自 `src/api/routes/file.ts`）
- 创建：`src/business/routes/invoice.ts`（迁移自 `src/api/routes/invoice.ts`）
- 创建：`src/business/routes/reconciliation.ts`（迁移自 `src/api/routes/reconciliation.ts`）
- 创建：`src/business/routes/template.ts`（迁移自 `src/api/routes/template.ts`）
- 创建：`src/business/routes/ai.ts`（迁移自 `src/api/routes/ai.ts`）
- 修改：`src/api/index.ts`（改引用 business 路由）

- [ ] **步骤 1：创建 `src/business/routes/` 目录**

```bash
mkdir -p src/business/routes src/business/services src/business/repositories
```

- [ ] **步骤 2：迁移所有路由文件到 `src/business/routes/`**

直接复制每个路由文件到新位置，import 路径相应更新：
- `auth.ts` → `business/routes/auth.ts`（import path 改为 `'../shared/types/...'`）
- `user.ts` → `business/routes/user.ts`
- `merchant.ts` → `business/routes/merchant.ts`
- `transaction.ts` → `business/routes/transaction.ts`
- `file.ts` → `business/routes/file.ts`
- `invoice.ts` → `business/routes/invoice.ts`
- `reconciliation.ts` → `business/routes/reconciliation.ts`
- `template.ts` → `business/routes/template.ts`
- `ai.ts` → `business/routes/ai.ts`

注意：每个路由文件中的 `FastifyPluginAsync` 类型和 `PrismaClient` import 路径需要调整。

- [ ] **步骤 3：更新 `src/api/index.ts` 引用 business 路由**

```typescript
// 改前：
import { createAuthRoutes } from './routes/auth.js';
import { createUserRoutes } from './routes/user.js';
// ...

// 改后：
import { createAuthRoutes } from '../business/routes/auth.js';
import { createUserRoutes } from '../business/routes/user.js';
// ...
```

- [ ] **步骤 4：验证编译通过**

```bash
npm run build
```

预期：编译成功

- [ ] **步骤 5：验证所有路由正常**

```bash
# 测试 auth login
curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"phone":"15801852984","password":"123456"}'
```

预期：正常响应

- [ ] **步骤 6：Commit**

```bash
git add src/business/ src/api/index.ts
git commit -m "refactor(business): move all routes to business layer"
```

---

## 任务 3：迁移 Services 到 Business 层

**文件：**
- 创建：`src/business/services/file-processor.ts`（迁移）
- 创建：`src/business/services/reconciliation.ts`（迁移）
- 创建：`src/business/services/llm.ts`（迁移）
- 创建：`src/business/services/invoice-ocr.ts`（迁移）

- [ ] **步骤 1：复制 services 到 `src/business/services/`**

- [ ] **步骤 2：更新路由中的 import 路径**

例如 `business/routes/file.ts` 中：
```typescript
// 改前：
import { FileProcessor, guessFileType } from '../../services/file-processor.js';

// 改后：
import { FileProcessor, guessFileType } from '../services/file-processor.js';
```

- [ ] **步骤 3：验证编译**

```bash
npm run build
```

- [ ] **步骤 4：Commit**

```bash
git commit -m "refactor(business): move services to business layer"
```

---

## 任务 4：创建 Repository 数据访问层

**文件：**
- 创建：`src/business/repositories/merchant.repo.ts`
- 创建：`src/business/repositories/transaction.repo.ts`
- 创建：`src/business/repositories/settlement.repo.ts`
- 创建：`src/business/repositories/invoice.repo.ts`

- [ ] **步骤 1：创建 `merchant.repo.ts`**

```typescript
import { PrismaClient } from '@prisma/client';

export class MerchantRepository {
  constructor(private prisma: PrismaClient) {}

  async findById(id: string) {
    return this.prisma.merchant.findUnique({ where: { id } });
  }

  async findByMerchantNo(merchantNo: string) {
    return this.prisma.merchant.findUnique({ where: { merchant_no: merchantNo } });
  }

  async findOrCreateDefault() {
    return this.prisma.merchant.upsert({
      where: { merchant_no: 'DEFAULT' },
      update: {},
      create: { merchant_no: 'DEFAULT', name: 'DEFAULT', status: 1 },
    });
  }

  async list(status?: number) {
    return this.prisma.merchant.findMany({
      where: status !== undefined ? { status } : {},
    });
  }
}
```

- [ ] **步骤 2：创建 `transaction.repo.ts`**

```typescript
import { PrismaClient } from '@prisma/client';

export class TransactionRepository {
  constructor(private prisma: PrismaClient) {}

  async saveJyTransaction(merchantId: string, data: any) {
    return this.prisma.jyTransaction.upsert({
      where: {
        merchantId_merchant_order_no: {
          merchantId,
          merchant_order_no: data.merchant_order_no || data.lakala_serial,
        },
      },
      update: {},
      create: { merchantId, ...data },
    });
  }

  async saveJsSettlement(merchantId: string, data: any) {
    return this.prisma.jsSettlement.upsert({
      where: {
        merchantId_lakala_serial_settle_date: {
          merchantId,
          lakala_serial: data.lakala_serial,
          settle_date: data.settle_date,
        },
      },
      update: {},
      create: { merchantId, ...data },
    });
  }

  // ... 类似其他 save 方法
}
```

- [ ] **步骤 3：创建 `settlement.repo.ts`**

```typescript
import { PrismaClient } from '@prisma/client';

export class SettlementRepository {
  constructor(private prisma: PrismaClient) {}

  async saveJzWalletSettlement(merchantId: string, data: any) {
    return this.prisma.jzWalletSettlement.upsert({
      where: {
        merchantId_settle_date_wallet_type: {
          merchantId,
          settle_date: data.settle_date,
          wallet_type: data.wallet_type,
        },
      },
      update: {},
      create: { merchantId, ...data },
    });
  }

  async saveAccAccountSettlement(merchantId: string, data: any) {
    return this.prisma.accAccountSettlement.upsert({
      where: {
        merchantId_account_no_settle_date: {
          merchantId,
          account_no: data.account_no,
          settle_date: data.settle_date,
        },
      },
      update: {},
      create: { merchantId, ...data },
    });
  }
}
```

- [ ] **步骤 4：创建 `invoice.repo.ts`**

```typescript
import { PrismaClient } from '@prisma/client';

export class InvoiceRepository {
  constructor(private prisma: PrismaClient) {}

  async create(merchantId: string, data: any) {
    return this.prisma.invoice.create({
      data: { merchantId, ...data },
    });
  }

  async update(id: string, data: any) {
    return this.prisma.invoice.update({ where: { id }, data });
  }

  async findById(id: string) {
    return this.prisma.invoice.findUnique({ where: { id } });
  }

  async list(where: any = {}) {
    return this.prisma.invoice.findMany({ where });
  }
}
```

- [ ] **步骤 5：Commit**

```bash
git add src/business/repositories/
git commit -m "feat(business): add repository layer for data access"
```

---

## 任务 5：实现 BFF Adapter 和 BFF Service

**文件：**
- 创建：`src/bff/adapters/qzt.adapter.ts`
- 创建：`src/bff/services/bff-file.service.ts`
- 修改：`src/bff/routes/bff.routes.ts`

- [ ] **步骤 1：创建 `qzt.adapter.ts`**

```typescript
export interface QztJyRecord {
  MERCHANT_ORDER_NO?: string;
  TRANS_DATE: string;
  TRANS_TIME: string;
  LAKALA_SERIAL: string;
  AMOUNT: string;
  FEE?: string;
  SETTLE_AMOUNT: string;
  PAY_METHOD?: string;
  CARD_NO?: string;
  BANK_NAME?: string;
  TRANS_TYPE: 'CONSUMPTION' | 'REFUND';
}

export interface QztJsRecord {
  TRANS_DATE: string;
  TRANS_TIME?: string;
  LAKALA_SERIAL: string;
  SETTLE_DATE: string;
  AMOUNT: string;
  FEE?: string;
  SETTLE_AMOUNT: string;
  SETTLE_STATUS: string;
}

export type FileType = 'JY' | 'JS' | 'JZ' | 'ACC' | 'SEP' | 'DW' | 'D0' | 'JY_FQ' | 'BUSINESS_ORDER';

/**
 * 将钱账通原始记录转换为内部格式
 */
export function qztToInternal(record: any, fileType: FileType): any {
  switch (fileType) {
    case 'JY':
      return {
        merchant_order_no: record.MERCHANT_ORDER_NO,
        trans_date: record.TRANS_DATE,
        trans_time: record.TRANS_TIME,
        lakala_serial: record.LAKALA_SERIAL,
        amount: BigInt(record.AMOUNT || 0),
        fee: BigInt(record.FEE || 0),
        settle_amount: BigInt(record.SETTLE_AMOUNT || 0),
        pay_method: record.PAY_METHOD,
        card_no: record.CARD_NO,
        bank_name: record.BANK_NAME,
        trans_type: record.TRANS_TYPE,
      };
    case 'JS':
      return {
        trans_date: record.TRANS_DATE,
        trans_time: record.TRANS_TIME,
        lakala_serial: record.LAKALA_SERIAL,
        settle_date: record.SETTLE_DATE,
        amount: BigInt(record.AMOUNT || 0),
        fee: BigInt(record.FEE || 0),
        settle_amount: BigInt(record.SETTLE_AMOUNT || 0),
        settle_status: parseInt(record.SETTLE_STATUS || '0'),
      };
    default:
      return record;
  }
}
```

- [ ] **步骤 2：创建 `bff-file.service.ts`**

```typescript
import type { PrismaClient } from '@prisma/client';
import { qztToInternal, type FileType } from '../adapters/qzt.adapter.js';
import { TransactionRepository } from '../../business/repositories/transaction.repo.js';
import { SettlementRepository } from '../../business/repositories/settlement.repo.js';

export class BffFileService {
  private transactionRepo: TransactionRepository;
  private settlementRepo: SettlementRepository;

  constructor(private prisma: PrismaClient) {
    this.transactionRepo = new TransactionRepository(prisma);
    this.settlementRepo = new SettlementRepository(prisma);
  }

  async processFile(content: string, filename: string, merchantId: string, fileType: FileType) {
    // 1. 解析钱账通原始数据
    const records = this.parseQztContent(content, filename);

    // 2. 转换格式
    const internalRecords = records.map((r) => qztToInternal(r, fileType));

    // 3. 通过 Repository 保存
    let savedCount = 0;
    for (const record of internalRecords) {
      await this.saveByType(fileType, merchantId, record);
      savedCount++;
    }

    return { success: true, records: savedCount, fileId: `${fileType}_${Date.now()}` };
  }

  private async saveByType(fileType: FileType, merchantId: string, record: any) {
    switch (fileType) {
      case 'JY':
        await this.transactionRepo.saveJyTransaction(merchantId, record);
        break;
      case 'JS':
        await this.transactionRepo.saveJsSettlement(merchantId, record);
        break;
      case 'JZ':
        await this.settlementRepo.saveJzWalletSettlement(merchantId, record);
        break;
      case 'ACC':
        await this.settlementRepo.saveAccAccountSettlement(merchantId, record);
        break;
      // ... 其他类型
    }
  }

  private parseQztContent(content: string, filename: string): any[] {
    // 根据文件类型解析钱账通文件
    // 实际实现需要根据文件格式来写解析逻辑
    return [];
  }
}
```

- [ ] **步骤 3：实现 `bff.routes.ts` 完整接口**

```typescript
import type { FastifyPluginAsync } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import { BffFileService } from '../services/bff-file.service.js';

export function createBffRoutes(prisma: PrismaClient): FastifyPluginAsync {
  const bffService = new BffFileService(prisma);

  return async (fastify) => {
    // 钱账通文件接收
    fastify.post('/bff/files/ingest', async (request, reply) => {
      const body = request.body as any;

      const content = body.content || '';
      const filename = body.filename || 'qzt.dat';
      const merchantId = body.merchantId || request.headers['x-merchant-id'];
      const fileType = body.fileType || body.file_type;

      if (!merchantId) {
        return reply.status(400).send({ code: 1, message: 'merchantId required' });
      }

      if (!fileType) {
        return reply.status(400).send({ code: 2, message: 'fileType required' });
      }

      try {
        const result = await bffService.processFile(content, filename, merchantId, fileType);
        return { code: 0, message: 'success', data: result };
      } catch (err: any) {
        return reply.status(500).send({ code: 3, message: err.message });
      }
    });
  };
}
```

- [ ] **步骤 4：在 `src/api/index.ts` 更新 BFF 注册，传入 prisma**

```typescript
import { createBffRoutes } from '../bff/routes/bff.routes.js';
// ...
await fastify.register((instance) => createBffRoutes(prisma)(instance), { prefix });
```

- [ ] **步骤 5：验证编译和功能**

```bash
npm run build
curl -X POST http://localhost:3000/api/v1/bff/files/ingest \
  -H 'Content-Type: application/json' \
  -d '{"content":"测试","filename":"JY_20260417.dat","merchantId":"e310ccb7-2708-416b-8bbc-91dc5f27d270","fileType":"JY"}'
```

预期：`{"code":0,"message":"success","data":{"success":true,"records":0,...}}`

- [ ] **步骤 6：Commit**

```bash
git add src/bff/
git commit -m "feat(bff): implement QZT adapter and file service"
```

---

## 任务 6：修改 file-processor 使用 Repository

**文件：**
- 修改：`src/business/services/file-processor.ts`

- [ ] **步骤 1：注入 Repository 到 FileProcessor**

```typescript
import { TransactionRepository } from '../repositories/transaction.repo.js';
import { SettlementRepository } from '../repositories/settlement.repo.js';

export class FileProcessor {
  private transactionRepo: TransactionRepository;
  private settlementRepo: SettlementRepository;

  setPrisma(prisma: PrismaClient): void {
    this.prisma = prisma;
    this.transactionRepo = new TransactionRepository(prisma);
    this.settlementRepo = new SettlementRepository(prisma);
  }

  private async saveRecords(fileType: string, records: any[], fileId?: string, merchantId?: string) {
    // 使用 repository 而不是直接调用 prisma
  }
}
```

- [ ] **步骤 2：验证编译**

```bash
npm run build
```

- [ ] **步骤 3：Commit**

```bash
git commit -m "refactor(business): file-processor uses repository layer"
```

---

## 任务 7：最终验证和清理

- [ ] **步骤 1：运行构建**

```bash
npm run build
```

- [ ] **步骤 2：运行测试（如果存在）**

```bash
npm test 2>/dev/null || echo "No tests"
```

- [ ] **步骤 3：验证 BFF 和业务路由共存**

```bash
curl http://localhost:3000/api/v1/bff/files/ingest -X POST -d '{}'
curl http://localhost:3000/api/v1/auth/login -X POST -H 'Content-Type: application/json' -d '{}'
```

- [ ] **步骤 4：Commit**

```bash
git add -A
git commit -m "feat: complete BFF and business split implementation"
```

---

## 验证清单

- [ ] `npm run build` 通过
- [ ] `POST /api/v1/bff/files/ingest` 返回 501 或正常处理
- [ ] `POST /api/v1/auth/login` 正常工作
- [ ] `POST /api/v1/users/me/bind-merchant` 正常工作
- [ ] Repository 层可被 mock
- [ ] 无硬编码的 `merchantId = 1`
