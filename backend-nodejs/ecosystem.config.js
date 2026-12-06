/**
 * PM2 Ecosystem Config
 *
 * Run with:  pm2 start ecosystem.config.js
 * Reload:    pm2 reload healthmarket-backend
 *
 * cluster mode forks one process per CPU core — on a 2-core VPS this doubles
 * throughput; on a 4-core server it quadruples it. PM2 load-balances across them.
 */
module.exports = {
  apps: [{
    name:        'healthmarket-backend',
    script:      'server.js',
    exec_mode:   'cluster',
    instances:   'max',          // one per CPU core
    max_memory_restart: '400M',  // restart a worker if it leaks past 400MB
    env_production: {
      NODE_ENV: 'production',
      PORT:     3001,
    },
    // Graceful reload — new workers start before old ones die (zero downtime)
    wait_ready:   true,
    listen_timeout: 10000,
    kill_timeout:   5000,
    // Restart on crash but back off if crashing in a loop
    autorestart:  true,
    max_restarts: 10,
    min_uptime:   '10s',
    // Error and output log paths
    error_file:  '/var/log/pm2/healthmarket-error.log',
    out_file:    '/var/log/pm2/healthmarket-out.log',
    merge_logs:  true,
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
  }],
};
