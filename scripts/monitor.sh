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
