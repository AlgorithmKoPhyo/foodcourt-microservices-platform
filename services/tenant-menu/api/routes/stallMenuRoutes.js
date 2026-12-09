const express = require('express');
const mongoose = require('mongoose');
const redis = require('../config/redis');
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

  return res.status(200).json({
    success: true,
    service: 'tenant-menu',
    timestamp: new Date().toISOString(),
    dependencies: {
      mongodb: mongoState,
      redis: redisState,
    },
  });
});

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
