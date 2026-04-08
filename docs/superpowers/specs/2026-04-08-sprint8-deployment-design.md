---
name: Sprint 8 部署配置
description: 业财一体化MVP生产环境部署配置方案
type: project
---

# Sprint 8 部署配置设计

## 概述

为业财一体化MVP项目配置生产环境部署，包括CI/CD流水线、Nginx反向代理、PM2进程管理和监控告警。

## 部署架构

```
┌─────────────────────────────────────────────────────────┐
│                     服务器 (47.253.226.91)               │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐ │
│  │   Nginx     │───▶│  PM2集群    │───▶│ PostgreSQL  │ │
│  │  (80/443)   │    │  (2实例)    │    │   (5432)    │ │
│  └─────────────┘    └─────────────┘    └─────────────┘ │
│         │                  │                           │
│         ▼                  ▼                           │
│  ┌─────────────┐    ┌─────────────┐                   │
│  │  SSL证书    │    │  日志文件    │                   │
│  │ Let's Encrypt│   │  /var/log/  │                   │
│  └─────────────┘    └─────────────┘                   │
└─────────────────────────────────────────────────────────┘
```

## 组件清单

### 1. GitHub Actions CI/CD

**文件**: `.github/workflows/deploy.yml`

**触发条件**:
- push到main分支
- 手动触发

**流程**:
1. 检出代码
2. 安装Node.js 20
3. 安装依赖 (`npm ci`)
4. 生成Prisma客户端 (`npx prisma generate`)
5. 运行测试 (`npm test`)
6. 构建TypeScript (`npm run build`)
7. SSH部署到服务器

### 2. Nginx配置

**文件**: `deploy/nginx.conf`

**功能**:
- 反向代理到localhost:3000
- SSL/TLS配置（Let's Encrypt）
- 请求限流（10req/s per IP）
- Gzip压缩
- 静态资源缓存
- 健康检查端点

### 3. PM2配置

**文件**: `ecosystem.config.cjs`（更新）

**配置**:
- 集群模式：2实例
- 内存限制：512MB
- 自动重启
- 日志轮转（按日期）
- 环境变量管理

### 4. 部署脚本

**文件**: `deploy/deploy.sh`

**功能**:
- 拉取最新代码
- 安装依赖
- 运行数据库迁移
- 重启PM2进程
- 健康检查验证

### 5. 健康检查

**端点**: `GET /api/v1/health`

**返回**:
```json
{
  "status": "ok",
  "timestamp": "2026-04-08T12:00:00Z",
  "uptime": 3600,
  "database": "connected",
  "version": "1.0.0"
}
```

### 6. 监控脚本

**文件**: `scripts/health-check.sh`

**功能**:
- 每分钟检查健康端点
- 连续3次失败发送告警
- 记录响应时间

## 环境变量

**文件**: `.env.production`

```env
NODE_ENV=production
PORT=3000
DATABASE_URL=postgresql://user:pass@localhost:5432/yewu_prod
DEEPSEEK_API_KEY=sk-xxx
LOG_LEVEL=info
```

## 安全措施

1. **API安全**
   - 输入验证和sanitize
   - SQL注入防护（Prisma参数化查询）
   - 请求限流

2. **服务器安全**
   - SSH密钥认证
   - 防火墙规则（仅开放80/443/22）
   - 定期安全更新

3. **数据安全**
   - 数据库备份（每日）
   - 敏感信息加密存储
   - 日志脱敏

## 部署流程

### 首次部署

1. 服务器安装Node.js 20、PM2、Nginx、PostgreSQL
2. 配置Nginx和SSL证书
3. 克隆代码仓库
4. 配置环境变量
5. 运行部署脚本

### 日常更新

1. 代码推送到main分支
2. GitHub Actions自动执行CI/CD
3. 服务器自动拉取更新并重启

## 回滚策略

1. PM2保存上一个版本进程
2. 失败时执行 `pm2 restart all --update-env`
3. 代码回滚：`git reset --hard HEAD~1`

## 监控告警

1. **应用监控**: PM2监控面板
2. **日志监控**: 日志文件分析
3. **健康检查**: 每分钟自动检查
4. **告警方式**: 微信/邮件通知（可扩展）

---

**Why**: MVP阶段需要稳定可靠的部署方案，支持快速迭代和问题排查

**How to apply**: 按照本文档创建配置文件和脚本，配置服务器环境后执行首次部署
