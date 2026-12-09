const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const stallMenuRoutes = require('./routes/stallMenuRoutes');

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());

// Mount under both /api/v1/stalls and /api/v1/menus for flexible gateway/client routing
app.use('/api/v1/stalls', stallMenuRoutes);
app.use('/api/v1/menus', stallMenuRoutes);

app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found in tenant-menu`,
  });
});

app.use((err, req, res, next) => {
  console.error('[tenant-menu] Unhandled error:', err);
  return res.status(500).json({
    success: false,
    message: 'Internal server error',
  });
});

module.exports = app;
