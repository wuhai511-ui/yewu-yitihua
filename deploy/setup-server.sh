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
