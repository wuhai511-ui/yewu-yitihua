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
