const Redis = require('ioredis');

const redis = new Redis(process.env.REDIS_URL || 'redis://redis:6379', {
  maxRetriesPerRequest: 2,
  enableReadyCheck: true,
});

redis.on('error', (err) => {
  console.warn('[tenant-menu] Redis warning:', err.message);
});

module.exports = redis;
