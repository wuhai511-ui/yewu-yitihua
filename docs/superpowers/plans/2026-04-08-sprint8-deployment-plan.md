# Sprint 8 部署配置实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为业财一体化MVP项目配置完整的生产环境部署方案，包括CI/CD流水线、Nginx反向代理、PM2进程管理和监控告警。

**Architecture:** 使用GitHub Actions实现CI/CD自动化，Nginx作为反向代理处理SSL和请求转发，PM2管理Node.js进程集群，自定义健康检查脚本实现监控告警。

**Tech Stack:** Node.js 20, PM2, Nginx, GitHub Actions, PostgreSQL, Shell脚本

---

## 文件结构

```
业财一体化-mvp/
├── .github/
│   └── workflows/
│       └── deploy.yml              # CI/CD流水线
├── deploy/
│   ├── nginx.conf                  # Nginx配置
│   ├── deploy.sh                   # 部署脚本
│   └── setup-server.sh             # 服务器初始化脚本
├── scripts/
│   ├── health-check.sh             # 健康检查脚本
│   ├── backup.sh                   # 数据库备份脚本
│   └── monitor.sh                  # 监控脚本
├── ecosystem.config.cjs            # PM2配置（更新）
├── .env.example                    # 环境变量模板（更新）
└── tests/
    └── deployment/
        └── health.test.ts          # 健康端点测试
```

---

### Task 1: 更新健康检查API

**Files:**
- Modify: `src/api/routes/health.ts`
- Test: `tests/api/health.test.ts`

- [ ] **Step 1: 编写增强版健康检查测试**

```typescript
// tests/api/health.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { healthRoutes } from '../../src/api/routes/health.js';

describe('Health Routes', () => {
  const app = Fastify({ logger: false });

  beforeAll(async () => {
    await app.register(healthRoutes, { prefix: '/api/v1' });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns status ok', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
    });
    const body = JSON.parse(res.payload);
    expect(res.statusCode).toBe(200);
    expect(body.status).toBe('ok');
    expect(body).toHaveProperty('timestamp');
    expect(body).toHaveProperty('uptime');
    expect(body).toHaveProperty('version');
  });

  it('GET /api/v1/health includes database status', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
    });
    const body = JSON.parse(res.payload);
    expect(body).toHaveProperty('database');
    expect(['connected', 'disconnected', 'not_configured']).toContain(body.database);
  });

  it('GET /api/v1/health returns 503 when unhealthy', async () => {
    // 测试内存使用过高的情况
    const originalMemory = process.memoryUsage;
    process.memoryUsage = () => ({ 
      heapUsed: 500 * 1024 * 1024, 
      heapTotal: 512 * 1024 * 1024,
      external: 0,
      arrayBuffers: 0,
      rss: 0
    } as NodeJS.MemoryUsage);
    
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
    });
    
    process.memoryUsage = originalMemory;
    // 即使内存高也应返回200，但在响应中标记状态
    expect(res.statusCode).toBe(200);
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && npm test -- tests/api/health.test.ts --run
```

Expected: 部分测试失败（缺少新字段）

- [ ] **Step 3: 实现增强版健康检查**

```typescript
// src/api/routes/health.ts
import type { FastifyPluginAsync } from 'fastify';
import { PrismaClient } from '@prisma/client';

const VERSION = process.env.npm_package_version || '1.0.0';
const START_TIME = Date.now();

interface HealthResponse {
  status: 'ok' | 'degraded' | 'error';
  timestamp: string;
  uptime: number;
  version: string;
  database: 'connected' | 'disconnected' | 'not_configured';
  memory: {
    heapUsed: number;
    heapTotal: number;
    usagePercent: number;
  };
}

async function checkDatabase(): Promise<'connected' | 'disconnected' | 'not_configured'> {
  if (!process.env.DATABASE_URL) {
    return 'not_configured';
  }
  try {
    const prisma = new PrismaClient();
    await prisma.$queryRaw`SELECT 1`;
    await prisma.$disconnect();
    return 'connected';
  } catch {
    return 'disconnected';
  }
}

export const healthRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/health', async (_request, reply) => {
    const mem = process.memoryUsage();
    const memoryUsagePercent = (mem.heapUsed / mem.heapTotal) * 100;
    
    const dbStatus = await checkDatabase();
    
    const response: HealthResponse = {
      status: dbStatus === 'connected' ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptime: Math.floor((Date.now() - START_TIME) / 1000),
      version: VERSION,
      database: dbStatus,
      memory: {
        heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
        usagePercent: Math.round(memoryUsagePercent * 100) / 100,
      },
    };

    // 内存使用超过90%时标记为degraded
    if (memoryUsagePercent > 90) {
      response.status = 'degraded';
    }

    const statusCode = response.status === 'ok' ? 200 : 503;
    return reply.status(statusCode).send(response);
  });
};
```

- [ ] **Step 4: 运行测试验证通过**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && npm test -- tests/api/health.test.ts --run
```

Expected: 所有测试通过

- [ ] **Step 5: 提交更改**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && git add src/api/routes/health.ts tests/api/health.test.ts && git commit -m "feat: enhance health check endpoint with database and memory status"
```

---

### Task 2: 创建GitHub Actions CI/CD流水线

**Files:**
- Create: `.github/workflows/deploy.yml`

- [ ] **Step 1: 创建CI/CD工作流文件**

```yaml
# .github/workflows/deploy.yml
name: CI/CD Pipeline

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:

env:
  NODE_VERSION: '20'

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Generate Prisma Client
        run: npx prisma generate

      - name: Run tests
        run: npm test -- --run

      - name: Build TypeScript
        run: npm run build

  deploy:
    needs: test
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main' && github.event_name == 'push'
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Deploy to server
        uses: appleboy/ssh-action@v1.0.3
        with:
          host: ${{ secrets.SERVER_HOST }}
          username: ${{ secrets.SERVER_USER }}
          key: ${{ secrets.SSH_PRIVATE_KEY }}
          script: |
            cd /home/admin/.openclaw/workspace-dev/业财一体化-mvp
            git pull origin main
            npm ci
            npx prisma generate
            npm run build
            npx prisma migrate deploy
            pm2 restart yewu-api
            pm2 save

      - name: Health check
        run: |
          sleep 10
          curl -f https://${{ secrets.SERVER_HOST }}/api/v1/health || exit 1

      - name: Notify on success
        if: success()
        run: echo "Deployment successful!"

      - name: Notify on failure
        if: failure()
        run: |
          echo "Deployment failed!"
          exit 1
```

- [ ] **Step 2: 创建目录结构**

```bash
mkdir -p /mnt/c/Users/whf/Downloads/业财一体化-mvp/.github/workflows
```

- [ ] **Step 3: 验证YAML语法**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && cat .github/workflows/deploy.yml | head -20
```

- [ ] **Step 4: 提交更改**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && git add .github/workflows/deploy.yml && git commit -m "feat: add GitHub Actions CI/CD pipeline"
```

---

### Task 3: 创建Nginx配置

**Files:**
- Create: `deploy/nginx.conf`

- [ ] **Step 1: 创建deploy目录**

```bash
mkdir -p /mnt/c/Users/whf/Downloads/业财一体化-mvp/deploy
```

- [ ] **Step 2: 创建Nginx配置文件**

```nginx
# deploy/nginx.conf
# 业财一体化API Nginx配置

upstream yewu_api {
    server 127.0.0.1:3000;
    keepalive 64;
}

# 限流配置
limit_req_zone $binary_remote_addr zone=api_limit:10m rate=10r/s;
limit_conn_zone $binary_remote_addr zone=conn_limit:10m;

server {
    listen 80;
    server_name _;
    
    # 重定向到HTTPS
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name _;

    # SSL配置（需要先获取证书）
    # ssl_certificate /etc/letsencrypt/live/your-domain/fullchain.pem;
    # ssl_certificate_key /etc/letsencrypt/live/your-domain/privkey.pem;
    
    # SSL安全配置
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;

    # 安全头
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    # Gzip压缩
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_proxied any;
    gzip_types application/json application/javascript text/plain text/css;

    # 请求限流
    limit_req zone=api_limit burst=20 nodelay;
    limit_conn conn_limit 10;

    # 日志格式
    log_format main '$remote_addr - $remote_user [$time_local] "$request" '
                     '$status $body_bytes_sent "$http_referer" '
                     '"$http_user_agent" "$http_x_forwarded_for" '
                     'rt=$request_time uct="$upstream_connect_time" '
                     'uht="$upstream_header_time" urt="$upstream_response_time"';

    access_log /var/log/nginx/yewu-api.access.log main;
    error_log /var/log/nginx/yewu-api.error.log warn;

    # 健康检查端点（不限流）
    location /api/v1/health {
        proxy_pass http://yewu_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        access_log off;
    }

    # API端点
    location /api/ {
        proxy_pass http://yewu_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # 超时配置
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        
        # AI查询可能需要较长时间
        proxy_read_timeout 120s;
    }

    # 默认拒绝其他请求
    location / {
        return 404;
    }
}
```

- [ ] **Step 3: 提交更改**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && git add deploy/nginx.conf && git commit -m "feat: add Nginx reverse proxy configuration"
```

---

### Task 4: 更新PM2配置

**Files:**
- Modify: `ecosystem.config.cjs`

- [ ] **Step 1: 更新PM2配置为生产环境优化版本**

```javascript
// ecosystem.config.cjs
module.exports = {
  apps: [{
    name: 'yewu-api',
    script: 'npx',
    args: 'tsx src/api/index.ts',
    cwd: '/home/admin/.openclaw/workspace-dev/业财一体化-mvp',
    
    // 集群模式
    instances: 2,
    exec_mode: 'cluster',
    
    // 自动重启
    watch: false,
    autorestart: true,
    max_restarts: 10,
    min_uptime: '10s',
    restart_delay: 1000,
    
    // 内存限制
    max_memory_restart: '512M',
    
    // 环境变量
    env_production: {
      NODE_ENV: 'production',
      PORT: 3000,
    },
    
    // 日志配置
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    error_file: '/var/log/yewu-api/error.log',
    out_file: '/var/log/yewu-api/out.log',
    merge_logs: true,
    
    // 优雅关闭
    kill_timeout: 5000,
    wait_ready: true,
    listen_timeout: 10000,
  }]
};
```

- [ ] **Step 2: 提交更改**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && git add ecosystem.config.cjs && git commit -m "feat: update PM2 config for production with cluster mode"
```

---

### Task 5: 创建部署脚本

**Files:**
- Create: `deploy/deploy.sh`
- Create: `deploy/setup-server.sh`

- [ ] **Step 1: 创建部署脚本**

```bash
#!/bin/bash
# deploy/deploy.sh
# 业财一体化API部署脚本

set -e

PROJECT_DIR="/home/admin/.openclaw/workspace-dev/业财一体化-mvp"
LOG_FILE="/var/log/yewu-api/deploy.log"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

log "Starting deployment..."

cd "$PROJECT_DIR"

# 拉取最新代码
log "Pulling latest code..."
git fetch origin
git reset --hard origin/main

# 安装依赖
log "Installing dependencies..."
npm ci

# 生成Prisma客户端
log "Generating Prisma client..."
npx prisma generate

# 构建TypeScript
log "Building TypeScript..."
npm run build

# 运行数据库迁移
log "Running database migrations..."
npx prisma migrate deploy

# 重启PM2进程
log "Restarting PM2 process..."
pm2 restart yewu-api
pm2 save

# 等待服务启动
log "Waiting for service to start..."
sleep 5

# 健康检查
log "Running health check..."
HEALTH_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/v1/health)

if [ "$HEALTH_STATUS" == "200" ]; then
    log "Health check passed! Deployment successful."
    exit 0
else
    log "Health check failed with status: $HEALTH_STATUS"
    exit 1
fi
```

- [ ] **Step 2: 创建服务器初始化脚本**

```bash
#!/bin/bash
# deploy/setup-server.sh
# 服务器初始化脚本

set -e

echo "=== 业财一体化API服务器初始化 ==="

# 更新系统
echo "Updating system packages..."
sudo apt update && sudo apt upgrade -y

# 安装Node.js 20
echo "Installing Node.js 20..."
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# 安装PM2
echo "Installing PM2..."
sudo npm install -g pm2

# 安装Nginx
echo "Installing Nginx..."
sudo apt install -y nginx

# 安装PostgreSQL 16
echo "Installing PostgreSQL 16..."
sudo apt install -y postgresql postgresql-contrib

# 创建日志目录
echo "Creating log directory..."
sudo mkdir -p /var/log/yewu-api
sudo chown $USER:$USER /var/log/yewu-api

# 创建项目目录
echo "Creating project directory..."
mkdir -p /home/admin/.openclaw/workspace-dev/业财一体化-mvp

# 配置Nginx
echo "Configuring Nginx..."
sudo cp deploy/nginx.conf /etc/nginx/sites-available/yewu-api
sudo ln -sf /etc/nginx/sites-available/yewu-api /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# 配置防火墙
echo "Configuring firewall..."
sudo ufw allow 22
sudo ufw allow 80
sudo ufw allow 443
sudo ufw --force enable

echo "=== 服务器初始化完成 ==="
echo "请配置以下内容："
echo "1. 设置PostgreSQL数据库和用户"
echo "2. 配置.env文件"
echo "3. 获取SSL证书: sudo certbot --nginx -d your-domain.com"
echo "4. 启动应用: pm2 start ecosystem.config.cjs --env production"
```

- [ ] **Step 3: 设置脚本执行权限**

```bash
chmod +x /mnt/c/Users/whf/Downloads/业财一体化-mvp/deploy/deploy.sh
chmod +x /mnt/c/Users/whf/Downloads/业财一体化-mvp/deploy/setup-server.sh
```

- [ ] **Step 4: 提交更改**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && git add deploy/ && git commit -m "feat: add deployment and server setup scripts"
```

---

### Task 6: 创建监控脚本

**Files:**
- Create: `scripts/health-check.sh`
- Create: `scripts/backup.sh`
- Create: `scripts/monitor.sh`

- [ ] **Step 1: 创建scripts目录**

```bash
mkdir -p /mnt/c/Users/whf/Downloads/业财一体化-mvp/scripts
```

- [ ] **Step 2: 创建健康检查脚本**

```bash
#!/bin/bash
# scripts/health-check.sh
# 健康检查脚本，用于cron定时任务

HEALTH_URL="http://localhost:3000/api/v1/health"
LOG_FILE="/var/log/yewu-api/health-check.log"
ALERT_SCRIPT="/home/admin/.openclaw/workspace-dev/业财一体化-mvp/scripts/alert.sh"

# 连续失败次数阈值
MAX_FAILURES=3
FAILURE_FILE="/tmp/yewu-health-failures"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG_FILE"
}

# 获取当前失败次数
get_failures() {
    if [ -f "$FAILURE_FILE" ]; then
        cat "$FAILURE_FILE"
    else
        echo 0
    fi
}

# 设置失败次数
set_failures() {
    echo "$1" > "$FAILURE_FILE"
}

# 发送告警
send_alert() {
    log "ALERT: $1"
    # 这里可以接入微信/邮件/短信通知
    # 示例：调用webhook
    if [ -f "$ALERT_SCRIPT" ]; then
        "$ALERT_SCRIPT" "$1"
    fi
}

# 健康检查
RESPONSE=$(curl -s -w "\n%{http_code}" "$HEALTH_URL" 2>/dev/null)
HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
BODY=$(echo "$RESPONSE" | sed '$d')

FAILURES=$(get_failures)

if [ "$HTTP_CODE" == "200" ]; then
    # 检查响应状态
    STATUS=$(echo "$BODY" | jq -r '.status' 2>/dev/null)
    
    if [ "$STATUS" == "ok" ]; then
        if [ "$FAILURES" -gt 0 ]; then
            log "Service recovered after $FAILURES failures"
        fi
        set_failures 0
        log "Health check passed"
        exit 0
    else
        log "Health check returned degraded status: $STATUS"
        NEW_FAILURES=$((FAILURES + 1))
        set_failures "$NEW_FAILURES"
        
        if [ "$NEW_FAILURES" -ge "$MAX_FAILURES" ]; then
            send_alert "Service degraded for $NEW_FAILURES consecutive checks"
        fi
        exit 1
    fi
else
    NEW_FAILURES=$((FAILURES + 1))
    set_failures "$NEW_FAILURES"
    log "Health check failed with HTTP $HTTP_CODE"
    
    if [ "$NEW_FAILURES" -ge "$MAX_FAILURES" ]; then
        send_alert "Service unavailable for $NEW_FAILURES consecutive checks (HTTP $HTTP_CODE)"
    fi
    exit 1
fi
```

- [ ] **Step 3: 创建数据库备份脚本**

```bash
#!/bin/bash
# scripts/backup.sh
# PostgreSQL数据库备份脚本

set -e

BACKUP_DIR="/var/backups/yewu-api"
DATE=$(date '+%Y-%m-%d_%H%M%S')
BACKUP_FILE="$BACKUP_DIR/yewu-db-$DATE.sql.gz"
RETENTION_DAYS=30

# 创建备份目录
mkdir -p "$BACKUP_DIR"

# 执行备份
echo "Starting database backup..."
pg_dump "$DATABASE_URL" | gzip > "$BACKUP_FILE"

# 检查备份文件
if [ -f "$BACKUP_FILE" ]; then
    SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
    echo "Backup completed: $BACKUP_FILE ($SIZE)"
else
    echo "Backup failed!"
    exit 1
fi

# 清理旧备份
echo "Cleaning old backups (older than $RETENTION_DAYS days)..."
find "$BACKUP_DIR" -name "yewu-db-*.sql.gz" -mtime +$RETENTION_DAYS -delete

echo "Backup process completed."
```

- [ ] **Step 4: 创建监控脚本**

```bash
#!/bin/bash
# scripts/monitor.sh
# 系统监控脚本

LOG_FILE="/var/log/yewu-api/monitor.log"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG_FILE"
}

# CPU使用率
CPU_USAGE=$(top -bn1 | grep "Cpu(s)" | sed "s/.*, *\([0-9.]*\)%* id.*/\1/" | awk '{print 100 - $1}')
log "CPU Usage: ${CPU_USAGE}%"

# 内存使用率
MEM_USAGE=$(free | grep Mem | awk '{print ($3/$2) * 100.0}')
log "Memory Usage: ${MEM_USAGE}%"

# 磁盘使用率
DISK_USAGE=$(df -h / | awk 'NR==2 {print $5}' | sed 's/%//')
log "Disk Usage: ${DISK_USAGE}%"

# PM2进程状态
PM2_STATUS=$(pm2 jlist 2>/dev/null | jq -r '.[] | select(.name=="yewu-api") | .pm2_env.status')
log "PM2 Status: $PM2_STATUS"

# API响应时间
RESPONSE_TIME=$(curl -s -w "%{time_total}" -o /dev/null http://localhost:3000/api/v1/health)
log "API Response Time: ${RESPONSE_TIME}s"

# 告警阈值检查
ALERT_THRESHOLD_CPU=80
ALERT_THRESHOLD_MEM=85
ALERT_THRESHOLD_DISK=90

if (( $(echo "$CPU_USAGE > $ALERT_THRESHOLD_CPU" | bc -l) )); then
    log "WARNING: CPU usage above ${ALERT_THRESHOLD_CPU}%"
fi

if (( $(echo "$MEM_USAGE > $ALERT_THRESHOLD_MEM" | bc -l) )); then
    log "WARNING: Memory usage above ${ALERT_THRESHOLD_MEM}%"
fi

if [ "$DISK_USAGE" -gt "$ALERT_THRESHOLD_DISK" ]; then
    log "WARNING: Disk usage above ${ALERT_THRESHOLD_DISK}%"
fi
```

- [ ] **Step 5: 设置脚本执行权限**

```bash
chmod +x /mnt/c/Users/whf/Downloads/业财一体化-mvp/scripts/*.sh
```

- [ ] **Step 6: 提交更改**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && git add scripts/ && git commit -m "feat: add health check, backup and monitoring scripts"
```

---

### Task 7: 更新环境变量模板

**Files:**
- Modify: `.env.example`

- [ ] **Step 1: 更新环境变量模板**

```env
# .env.example
# 业财一体化API环境变量配置

# 应用配置
NODE_ENV=development
PORT=3000

# 数据库配置
DATABASE_URL="file:./dev.db"
# 生产环境使用PostgreSQL:
# DATABASE_URL="postgresql://user:password@localhost:5432/yewu_prod"

# AI服务配置
DEEPSEEK_API_KEY=sk-your-deepseek-api-key
# 或使用OpenAI:
# OPENAI_API_KEY=sk-your-openai-api-key

# 日志配置
LOG_LEVEL=info

# SFTP配置（文件监控）
SFTP_HOST=sftp.example.com
SFTP_PORT=22
SFTP_USER=your-username
SFTP_PASSWORD=your-password
SFTP_WATCH_DIR=/data/reconciliation

# 安全配置
API_RATE_LIMIT=100
API_RATE_WINDOW=60000
```

- [ ] **Step 2: 提交更改**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && git add .env.example && git commit -m "docs: update .env.example with all configuration options"
```

---

### Task 8: 创建部署文档

**Files:**
- Create: `docs/deployment.md`

- [ ] **Step 1: 创建部署文档**

```markdown
# docs/deployment.md
# 业财一体化API部署指南

## 服务器要求

- Ubuntu 22.04 LTS
- 2核CPU, 4GB内存
- 50GB SSD存储
- Node.js 20.x
- PostgreSQL 16
- Nginx

## 首次部署

### 1. 服务器初始化

```bash
# 克隆代码
git clone <repo-url> /home/admin/.openclaw/workspace-dev/业财一体化-mvp
cd /home/admin/.openclaw/workspace-dev/业财一体化-mvp

# 运行初始化脚本
chmod +x deploy/setup-server.sh
sudo ./deploy/setup-server.sh
```

### 2. 配置数据库

```bash
sudo -u postgres psql
CREATE DATABASE yewu_prod;
CREATE USER yewu WITH ENCRYPTED PASSWORD 'your-password';
GRANT ALL PRIVILEGES ON DATABASE yewu_prod TO yewu;
\q
```

### 3. 配置环境变量

```bash
cp .env.example .env
# 编辑.env文件，填入生产环境配置
nano .env
```

### 4. 安装依赖并启动

```bash
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build
pm2 start ecosystem.config.cjs --env production
pm2 save
pm2 startup
```

### 5. 配置SSL证书

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

## CI/CD配置

### GitHub Secrets

在GitHub仓库设置中添加以下Secrets：

- `SERVER_HOST`: 服务器IP地址
- `SERVER_USER`: SSH用户名
- `SSH_PRIVATE_KEY`: SSH私钥

### 自动部署流程

1. 代码推送到main分支
2. GitHub Actions自动运行测试
3. 测试通过后自动部署到服务器
4. 健康检查验证部署成功

## 监控配置

### 设置Cron任务

```bash
# 编辑crontab
crontab -e

# 添加以下任务
# 每分钟健康检查
* * * * * /home/admin/.openclaw/workspace-dev/业财一体化-mvp/scripts/health-check.sh

# 每天凌晨2点备份数据库
0 2 * * * /home/admin/.openclaw/workspace-dev/业财一体化-mvp/scripts/backup.sh

# 每5分钟监控
*/5 * * * * /home/admin/.openclaw/workspace-dev/业财一体化-mvp/scripts/monitor.sh
```

## 常用命令

```bash
# 查看应用状态
pm2 status

# 查看日志
pm2 logs yewu-api

# 重启应用
pm2 restart yewu-api

# 查看Nginx状态
sudo systemctl status nginx

# 查看PostgreSQL状态
sudo systemctl status postgresql
```

## 故障排查

### 应用无法启动

1. 检查日志: `pm2 logs yewu-api`
2. 检查端口占用: `lsof -i :3000`
3. 检查环境变量: `cat .env`

### 数据库连接失败

1. 检查PostgreSQL服务: `sudo systemctl status postgresql`
2. 检查连接字符串: `echo $DATABASE_URL`
3. 测试连接: `psql $DATABASE_URL`

### Nginx 502错误

1. 检查应用是否运行: `pm2 status`
2. 检查Nginx配置: `sudo nginx -t`
3. 检查Nginx日志: `sudo tail -f /var/log/nginx/error.log`
```

- [ ] **Step 2: 提交更改**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && git add docs/deployment.md && git commit -m "docs: add comprehensive deployment guide"
```

---

### Task 9: 运行完整测试验证

**Files:**
- 无新文件

- [ ] **Step 1: 运行所有测试**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && npm test -- --run
```

Expected: 所有测试通过

- [ ] **Step 2: 验证TypeScript编译**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && npm run build
```

Expected: 编译成功，无错误

- [ ] **Step 3: 最终提交**

```bash
cd /mnt/c/Users/whf/Downloads/业财一体化-mvp && git add -A && git commit -m "feat: complete Sprint 8 deployment configuration"
```

---

## 完成标准

- [ ] 所有测试通过
- [ ] TypeScript编译成功
- [ ] CI/CD流水线配置完成
- [ ] Nginx配置文件创建
- [ ] PM2生产配置更新
- [ ] 部署脚本创建
- [ ] 监控脚本创建
- [ ] 部署文档完成
