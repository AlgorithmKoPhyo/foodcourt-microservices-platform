const express = require('express');
const mongoose = require('mongoose');
const redis = require('./config/redis');
const billingRoutes = require('./routes/billingRoutes');

const app = express();

app.use(express.json({ limit: '2mb' }));

// Health Check Endpoint
app.get('/api/v1/billing/health', async (req, res) => {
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
    service: 'billing-settle',
    timestamp: new Date().toISOString(),
    dependencies: {
      mongodb: mongoState,
      redis: redisState,
    },
  });
});

// Billing Routes
app.use('/api/v1', billingRoutes);

// 404 Handler
app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found on billing-settle`,
  });
});

// Error Handler
app.use((err, req, res, next) => {
  console.error('[billing-settle] Unhandled error:', err);
  return res.status(500).json({
    success: false,
    message: 'Internal server error in billing-settle',
  });
});

module.exports = app;
