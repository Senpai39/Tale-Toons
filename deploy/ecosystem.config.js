// ============================================================
// Tale Toons — PM2 Ecosystem Configuration
// Start: pm2 start deploy/ecosystem.config.js
// Monitor: pm2 list / pm2 logs
// Auto-restart on boot: pm2 save && pm2 startup
// ============================================================

module.exports = {
  apps: [
    {
      name: 'node-api',
      script: './backend/server.js',
      cwd: '/var/www/taletoons',
      env: {
        NODE_ENV: 'production',
        PORT: 5000
      },
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      error_file: '/var/www/taletoons-data/logs/node-error.log',
      out_file: '/var/www/taletoons-data/logs/node-out.log',
      merge_logs: true
    },
    {
      name: 'python-ai',
      script: './ai_service/app.py',
      interpreter: '/var/www/taletoons/ai_service/venv/bin/python',
      cwd: '/var/www/taletoons',
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      error_file: '/var/www/taletoons-data/logs/python-error.log',
      out_file: '/var/www/taletoons-data/logs/python-out.log',
      merge_logs: true
    }
  ]
};
