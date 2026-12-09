const express = require('express');
const mongoose = require('mongoose');
const redis = require('./config/redis');
const orderRoutes = require('./routes/orderRoutes');
const kdsRoutes = require('./routes/kdsRoutes');

const app = express();

app.use(express.json({ limit: '2mb' }));

// Health Check Endpoint
app.get('/api/v1/orders/health', async (req, res) => {
  const mongoState = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  let redisState = 'disconnected';
  try {
    const pong = await redis.ping();
    if (pong === 'PONG') redisState = 'connected';
  } catch (_) {
    redisState = 'disconnected';
  }

  return res.status(200).json({
    success: true,
    service: 'order-kds',
    timestamp: new Date().toISOString(),
    dependencies: {
      mongodb: mongoState,
      redis: redisState,
    },
  });
});

// Order Routes
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1', kdsRoutes);

// 404 Handler
app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found on order-kds`,
  });
});

// Error Handler
app.use((err, req, res, next) => {
  console.error('[order-kds] Unhandled error:', err);
  return res.status(500).json({
    success: false,
    message: 'Internal server error in order-kds',
  });
});

module.exports = app;
