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
