const express = require('express');
const mongoose = require('mongoose');
const auditRoutes = require('./routes/auditRoutes');

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/v1/audit/health', (req, res) => {
  const dbState = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  return res.status(200).json({
    success: true,
    service: 'audit-logging',
    timestamp: new Date().toISOString(),
    dependencies: {
      mongodb: dbState,
    },
  });
});

app.use('/api/v1', auditRoutes);

app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found on audit-logging`,
  });
});

module.exports = app;
