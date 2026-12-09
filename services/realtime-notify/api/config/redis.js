const Redis = require('ioredis');

const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';

const pubClient = new Redis(REDIS_URL, {
  maxRetriesPerRequest: null,
});

const subClient = pubClient.duplicate();

pubClient.on('error', (err) => {
  console.error('[realtime-notify] Redis pub error:', err.message);
});

subClient.on('error', (err) => {
  console.error('[realtime-notify] Redis sub error:', err.message);
});

module.exports = {
  pubClient,
  subClient,
};
