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
