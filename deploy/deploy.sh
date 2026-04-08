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
