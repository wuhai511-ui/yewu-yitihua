# BFF 与业务后台拆分设计方案

**日期：** 2026-04-17
**状态：** 已批准

---

## 1. 背景

当前 `src/api/routes/` 和 `src/services/file-processor.ts` 混在一起，BFF（对接钱账通）和业务后台职责边界模糊。钱账通文件对接逻辑直接写库，导致：
- 钱账通接口变更可能影响业务层
- 难以独立部署/迭代
- 难以对接其他渠道

---

## 2. 目标架构

```
src/
├── bff/                        # BFF 层：对接钱账通
│   ├── routes/
│   │   └── bff.ts             # 钱账通文件接收接口
│   ├── adapters/
│   │   └── qzt-adapter.ts    # 钱账通数据格式 → 内部格式转换
│   └── services/
│       └── bff-file.service.ts # BFF 文件处理逻辑
│
├── business/                    # 业务后台：自有逻辑
│   ├── routes/                # API 路由
│   │   ├── auth.ts
│   │   ├── user.ts
│   │   ├── merchant.ts
│   │   ├── transaction.ts
│   │   ├── invoice.ts
│   │   ├── file.ts
│   │   ├── reconciliation.ts
│   │   ├── template.ts
│   │   └── ai.ts
│   ├── services/
│   │   ├── file-processor.ts  # 文件解析（已存在，迁移至此）
│   │   ├── reconciliation.ts
│   │   ├── llm.ts
│   │   └── invoice-ocr.ts
│   └── repositories/          # 数据访问层（新增）
│       ├── merchant.repo.ts
│       ├── transaction.repo.ts
│       ├── settlement.repo.ts
│       └── invoice.repo.ts
│
└── shared/                     # 共用
    ├── db/
    │   └── pool.ts
    └── types/
        └── database.ts
```

---

## 3. 路由分配

| 路径前缀 | 归属 | 说明 |
|----------|------|------|
| `/api/v1/bff/*` | BFF | 钱账通文件接收、状态查询 |
| `/api/v1/files/*` | 业务后台 | 文件管理（业务侧上传） |
| `/api/v1/transactions/*` | 业务后台 | 交易流水查询 |
| `/api/v1/invoices/*` | 业务后台 | 发票管理 |
| `/api/v1/merchants/*` | 业务后台 | 商户管理 |
| `/api/v1/users/*` | 业务后台 | 用户、门店绑定 |
| `/api/v1/reconciliation/*` | 业务后台 | 对账管理 |
| `/api/v1/ai/*` | 业务后台 | AI 对话 |
| `/api/v1/auth/*` | 业务后台 | 登录认证 |

---

## 4. 数据流

### BFF 路径（钱账通对接）
```
钱账通系统
    ↓ 推送文件
POST /api/v1/bff/files/ingest
    ↓
bff/routes/bff.ts
    ↓ 原始数据 + merchantId
bff/services/bff-file.service.ts
    ↓ 格式转换（qzt-adapter.ts）
business/repositories/*.ts
    ↓ 写入
Prisma → 数据库
```

### 业务后台路径
```
前端/其他系统
    ↓
POST /api/v1/files/upload
    ↓
business/services/file-processor.ts
    ↓ 解析 + 业务处理
business/repositories/*.ts
    ↓
Prisma → 数据库
```

---

## 5. Repository 层设计

所有数据库写入通过 Repository 层，不允许跨层直接调用 Prisma。

```typescript
// business/repositories/merchant.repo.ts
export class MerchantRepository {
  constructor(private prisma: PrismaClient) {}

  async findById(id: string) { ... }
  async findByMerchantNo(merchantNo: string) { ... }
  async create(data: Prisma.MerchantCreateInput) { ... }
}

// business/repositories/transaction.repo.ts
export class TransactionRepository {
  constructor(private prisma: PrismaClient) {}

  async saveJyTransaction(merchantId: string, data: JyTransactionData) { ... }
  async saveJsSettlement(merchantId: string, data: JsSettlementData) { ... }
  // ... 其他 save 方法
}
```

---

## 6. BFF Adapter 设计

```typescript
// bff/adapters/qzt-adapter.ts

interface QztRecord {
  // 钱账通原始字段
  MERCHANT_NO: string;
  TRANS_DATE: string;
  // ...
}

/**
 * 将钱账通原始记录转换为内部格式
 */
export function toInternalFormat(record: QztRecord, fileType: string): InternalRecord {
  switch (fileType) {
    case 'JY':
      return {
        merchantOrderNo: record.MERCHANT_ORDER_NO,
        transDate: record.TRANS_DATE,
        // ...
      };
    // ...
  }
}
```

---

## 7. 迁移步骤

### Phase 1: 创建骨架（不破坏现有功能）
1. 创建 `src/bff/` 目录结构
2. 创建 `src/business/repositories/` 目录结构
3. 将现有路由注册为 business 层（路径不变）
4. 新增 `/api/v1/bff/*` 路由骨架（暂时返回 501）

### Phase 2: 迁移数据访问层
5. 创建 `MerchantRepository`
6. 创建 `TransactionRepository`
7. 创建 `SettlementRepository`
8. 创建 `InvoiceRepository`
9. 修改 `file-processor.ts` 使用 Repository

### Phase 3: 完善 BFF 层
10. 实现 `qzt-adapter.ts`
11. 实现 `bff-file.service.ts`
12. 实现 `/api/v1/bff/files/ingest`

### Phase 4: 清理
13. 移除 `src/api/routes/` 中的硬编码 merchantId 逻辑
14. 统一通过 Repository 层访问数据

---

## 8. 影响分析

| 范围 | 影响 |
|------|------|
| 现有 API 路径 | 无变化（保持兼容） |
| 数据库 | 无变化 |
| 钱账通对接 | 新增 `/api/v1/bff/*` |
| 部署 | 可独立部署 BFF 和 business |

---

## 9. 验证标准

- [x] `npm run build` 通过
- [x] `POST /api/v1/bff/files/ingest` 能正确接收钱账通数据
- [x] 业务后台路由不受 BFF 层影响
- [x] Repository 层可被 mock，单元测试可隔离运行
- [x] BFF /bff/health 返回正常
- [x] Business /auth/login 返回正常
- [x] /health 返回正常
