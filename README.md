# 业财一体化 MVP（完整版）

## 项目路径
`/home/admin/.openclaw/workspace-dev/业财一体化-mvp/`

## 项目概述
基于拉卡拉备付金分账生态的 AI 驱动业财一体化增值服务平台。

## 核心功能
- AI 自然语言查询交易/分账数据
- 自动对账（11种对账文件自动解析）
- AI 主动询问开票/分账/凭证
- 财务凭证自动生成（CFCA 签名）
- 五流合一：资金流/发票流/业务流/合同流/信息流

## 技术栈
- 后端：Node.js 20 + Fastify
- ORM：Prisma
- 数据库：PostgreSQL 16
- 缓存/队列：Redis 7 + BullMQ
- AI：OpenAI / DeepSeek
- 测试：Vitest

## 数据库货币规范
**所有货币金额统一使用 INTEGER（分）**，不允许 Float/Double。

## 对账文件规范（11种）

| 文件 | 说明 | 产出时间 |
|------|------|---------|
| JY_ | 交易明细 | D+1 0:00 |
| JS_ | 结算明细 | D+1 12:00 |
| JZ_ | 钱包结算 | D+1 7:00 |
| ACC_ | 账户结算 | D+1 10:00 |
| SEP_ | 分账明细 | D+1 6:00 |
| SEP_SUM_ | 分账汇总 | D+1 6:00 |
| DW_ | 提现对账 | D+1 12:00 |
| DW_RD_ | 提现退票 | D+1 12:00 |
| D0_ | D0提现 | D+1 12:00 |
| JY_FQ_ | 分期交易 | D+1 6:00 |
| PNG | 电子签购单 | D+1 |

## 项目状态

- [x] 可行性分析完成
- [x] 系统设计完成
- [x] PPT 汇报材料完成
- [x] 表结构接入（11种文件完整字段）
- [x] MVP 技术方案制定（1462行）
- [ ] Sprint 1 基础设施 + 工具层（TDD）
- [ ] Sprint 2 数据库 + 迁移
- [ ] Sprint 3-4 解析引擎（11种文件）
- [ ] Sprint 5 对账核心
- [ ] Sprint 6 API 路由 + AI 对话
- [ ] Sprint 7 端到端 + 性能
- [ ] Sprint 8 部署 + 上线

## 文档
- 技术方案：`docs/technical-plan.md`（完整版，基于11种文件规范）
- 可行性分析：`/home/admin/.openclaw/workspace/docs/plans/2026-04-04-业财一体化可行性分析报告-汇总版.md`
- 系统设计：`/home/admin/.openclaw/workspace/docs/plans/2026-04-04-业财一体化系统设计.md`
- PPT v2：`/home/admin/.openclaw/workspace/ppt_project/业财一体化_项目可行性分析_v2.pptx`

## 目录结构
```
业财一体化-mvp/
├── docs/
│   └── technical-plan.md   # 技术实现方案（完整版）
├── src/                    # 源代码（TBD）
├── tests/                  # 测试代码（TDD）（TBD）
└── scripts/                # 运维脚本（TBD）
```
