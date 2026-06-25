# ============================================================
# Tale Toons — DigitalOcean Deployment Guide
# ============================================================
# This file documents the exact steps to deploy Tale Toons.
# Keep this file for reference during your FYP presentation.
# ============================================================

## Pre-Requisites
- DigitalOcean account (with $200 GitHub Student Pack credit)
- SSH key pair on your laptop
- This project folder ready

---

## Step 1: Create DigitalOcean Droplet

1. Go to https://cloud.digitalocean.com/droplets/new
2. Settings:
   - **Image**: Ubuntu 24.04 LTS
   - **Size**: Basic plan → $6/month (1 vCPU, 1GB RAM, 25GB SSD)
   - **Region**: Pick closest to you (e.g., LON1 or BLR1)
   - **Authentication**: SSH Keys → upload your laptop's public key
     - Windows: `cat ~/.ssh/id_ed25519.pub` (already generated)
   - **Hostname**: `tale-toons`
3. Click "Create Droplet" — note the IP address

---

## Step 2: Create GitHub Repository

On your laptop, from the project directory:

```bash
cd "e:\Final Year Project\Tale Toons Website"
git init
git add .
git commit -m "Initial commit - Tale Toons FYP"
git remote add origin https://github.com/YOUR_USERNAME/tale-toons.git
git branch -M main
git push -u origin main
```

---

## Step 3: SSH Into Droplet & Setup

```bash
ssh root@YOUR_DROPLET_IP

# Clone your repo
mkdir -p /var/www
cd /var/www
git clone https://github.com/Abdullah6301/taletoons.git

# Run the setup script
bash /var/www/taletoons/deploy/setup.sh
```

---

## Step 4: Install Dependencies

```bash
# Node.js dependencies
cd /var/www/taletoons
npm install --production

# Python virtual environment
cd ai_service
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
pip install modal
deactivate
```

---

## Step 5: Configure Environment

1. On your **LAPTOP**, open a new terminal and upload the env file:
   ```bash
   cd "e:\Final Year Project\Tale Toons Website"
   scp deploy/.env.production root@YOUR_DROPLET_IP:/var/www/taletoons/.env
   ```

2. Back on your **DROPLET**, edit the env file to replace YOUR_DROPLET_IP:
   ```bash
   nano /var/www/taletoons/.env
   ```

# Create log directory
mkdir -p /var/www/taletoons-data/logs
```

---

## Step 6: Build & Upload Frontend

On your LAPTOP (not the Droplet):

```bash
cd "e:\Final Year Project\Tale Toons Website"
npm run build

# Upload build folder to Droplet
scp -r build root@YOUR_DROPLET_IP:/var/www/taletoons/
```

---

## Step 7: Configure Nginx

On the Droplet:

```bash
cp /var/www/taletoons/deploy/nginx.conf /etc/nginx/sites-available/default
nginx -t                    # Test config — should say "syntax is ok"
systemctl restart nginx
```

---

## Step 8: Setup Modal (for Video Generation)

1. Go to **[modal.com](https://modal.com/)** in your browser and log in.
2. Click your profile/workspace in the top left, go to **Settings**, then **API Tokens**.
3. Click **New Token** and copy the command it gives you.
4. Run that command on the Droplet:

```bash
# First, activate the virtual environment where modal is installed:
cd /var/www/taletoons/ai_service
source venv/bin/activate

# Then paste your token command, which looks something like this:
modal token set --token-id ak-YOUR_TOKEN_ID --token-secret as-YOUR_TOKEN_SECRET

# You can deactivate afterwards
deactivate
```

---

## Step 9: Start Services with PM2

```bash
cd /var/www/taletoons
pm2 start deploy/ecosystem.config.js

# Verify both are running
pm2 list

# Save PM2 process list (auto-restart on reboot)
pm2 save
pm2 startup    # Follow the output command
```

---

## Step 10: Verification Checklist

```bash
# Check PM2 status
pm2 list
# Expected: node-api (online), python-ai (online)

# Check Node.js health
curl http://localhost:5000/api/health

# Check Python AI health
curl http://localhost:8000/api/health

# Check Nginx
curl http://YOUR_DROPLET_IP

# Check firewall
ufw status
# Expected: Nginx Full (ALLOW), OpenSSH (ALLOW)

# View logs if needed
pm2 logs node-api --lines 50
pm2 logs python-ai --lines 50
```

---

## Useful PM2 Commands

```bash
pm2 list              # Show all processes
pm2 logs              # Stream all logs
pm2 restart all        # Restart all services
pm2 restart node-api   # Restart just Node
pm2 restart python-ai  # Restart just Python
pm2 monit             # Real-time monitoring dashboard
```

---

## Cost Estimate
- Droplet: $6/month (covered by $200 GitHub Student Pack)
- Modal: Pay-per-use (A100 GPU, ~$0.001-0.01 per video generation)
- Total: Well under $200 for entire academic year
