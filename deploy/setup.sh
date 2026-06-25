#!/bin/bash
# ============================================================
# Tale Toons — DigitalOcean Droplet Setup Script
# Run as root: bash /var/www/tale-toons/deploy/setup.sh
# ============================================================

set -e
echo "🚀 Tale Toons — Server Setup Starting..."

# 1. System updates
echo "📦 Updating system packages..."
apt update && apt upgrade -y

# 2. Install Node.js 20.x (LTS)
echo "📦 Installing Node.js 20.x..."
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
apt install -y nodejs
echo "   Node.js: $(node --version)"
echo "   npm: $(npm --version)"

# 3. Install Python 3, pip, venv
echo "📦 Installing Python 3..."
apt install -y python3 python3-pip python3-venv
echo "   Python: $(python3 --version)"

# 4. Install Nginx and Git
echo "📦 Installing Nginx & Git..."
apt install -y nginx git

# 5. Install PM2 (Process Manager)
echo "📦 Installing PM2..."
npm install -g pm2

# 6. Create data & asset directories
echo "📁 Creating directories..."
mkdir -p /var/www/tale-toons-data
mkdir -p /var/www/tale-toons/assets/scenes
mkdir -p /var/www/tale-toons/assets/videos

# 7. Firewall configuration
echo "🔥 Configuring firewall..."
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

# 8. Install Modal CLI (for video generation)
echo "📦 Installing Modal CLI..."
pip3 install modal

echo ""
echo "✅ Setup complete! Next steps:"
echo "   1. Clone your repo: cd /var/www && git clone <repo_url> tale-toons"
echo "   2. Copy .env file to /var/www/tale-toons/.env"
echo "   3. Install Node deps: cd tale-toons && npm install --production"
echo "   4. Setup Python venv: cd ai_service && python3 -m venv venv && source venv/bin/activate && pip install -r requirements.txt"
echo "   5. Upload frontend build: scp -r build root@<ip>:/var/www/tale-toons/"
echo "   6. Configure Nginx: cp deploy/nginx.conf /etc/nginx/sites-available/default && nginx -t && systemctl restart nginx"
echo "   7. Setup Modal: modal token set --token-id <ID> --token-secret <SECRET>"
echo "   8. Start services: pm2 start deploy/ecosystem.config.js && pm2 save && pm2 startup"
echo ""
