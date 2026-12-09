const express = require('express');
const { pubClient } = require('./config/redis');

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/v1/realtime/health', async (req, res) => {
  let redisState = 'disconnected';
  try {
    const pong = await pubClient.ping();
    if (pong === 'PONG') redisState = 'connected';
  } catch (_) {
    redisState = 'disconnected';
  }

  return res.status(200).json({
    success: true,
    service: 'realtime-notify',
    timestamp: new Date().toISOString(),
    dependencies: {
      redis: redisState,
    },
  });
});

app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found on realtime-notify`,
  });
});

module.exports = app;
