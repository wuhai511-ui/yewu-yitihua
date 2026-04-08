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

## API端点

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/v1/health` | GET | 健康检查 |
| `/api/v1/ready` | GET | 就绪检查 |
| `/api/v1/ai/query` | POST | AI自然语言查询 |
| `/api/v1/merchants` | GET | 商户列表 |
| `/api/v1/files` | GET | 文件列表 |
| `/api/v1/reconciliation/:date` | POST | 执行对账 |

## 健康检查响应示例

```json
{
  "status": "ok",
  "timestamp": "2026-04-08T12:00:00.000Z",
  "uptime": 3600,
  "version": "1.0.0",
  "database": "connected",
  "memory": {
    "heapUsed": 45,
    "heapTotal": 128,
    "usagePercent": 35.16
  }
}
```
