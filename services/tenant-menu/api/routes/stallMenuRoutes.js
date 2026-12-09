const express = require('express');
const mongoose = require('mongoose');
const redis = require('../config/redis');
const { checkS3Health } = require('../config/s3');
const verifyJwt = require('../middlewares/verifyJwt');
const { requireRole, enforceStallOwnership } = require('../middlewares/requireRole');
const {
  listStalls,
  getStallById,
  createStall,
  updateStall,
  listMenuItemsByStall,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
  generateTableQr,
  verifyTableQr,
  toggleMenuItem86,
  uploadMenuItemImage,
} = require('../controllers/stallMenuController');

const router = express.Router();

// Health Check
router.get('/health', async (req, res) => {
  const mongoState = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  let redisState = 'disconnected';
  try {
    const pong = await redis.ping();
    if (pong === 'PONG') redisState = 'connected';
  } catch (_) {
    redisState = 'disconnected';
  }
  const s3State = await checkS3Health();

  return res.status(200).json({
    success: true,
    service: 'tenant-menu',
    timestamp: new Date().toISOString(),
    dependencies: {
      mongodb: mongoState,
      redis: redisState,
      s3: s3State,
    },
  });
});

// Table QR Generation & Verification Routes (placed before /:stallId)
router.post('/tables/qr', verifyJwt, requireRole('UR-06', 'UR-07'), generateTableQr);
router.get('/tables/verify/:token', verifyTableQr);

// Menu Item 86 Toggle & Image Upload Routes
router.patch('/:id/86', verifyJwt, requireRole('UR-03', 'UR-06', 'UR-07'), toggleMenuItem86);
router.post('/:id/image', verifyJwt, requireRole('UR-03', 'UR-06', 'UR-07'), uploadMenuItemImage);

// Public / Customer Browsing Routes
router.get('/', listStalls);
router.get('/:stallId', getStallById);
router.get('/:stallId/menus', listMenuItemsByStall);

// Protected Stall & Menu Management Routes
router.post('/', verifyJwt, requireRole('UR-06', 'UR-07'), createStall);
router.patch('/:stallId', verifyJwt, requireRole('UR-03', 'UR-06', 'UR-07'), enforceStallOwnership, updateStall);
router.post('/:stallId/menus', verifyJwt, requireRole('UR-03', 'UR-06', 'UR-07'), enforceStallOwnership, createMenuItem);
router.patch('/:stallId/menus/:itemId', verifyJwt, requireRole('UR-03', 'UR-06', 'UR-07'), enforceStallOwnership, updateMenuItem);
router.delete('/:stallId/menus/:itemId', verifyJwt, requireRole('UR-03', 'UR-06', 'UR-07'), enforceStallOwnership, deleteMenuItem);

module.exports = router;
