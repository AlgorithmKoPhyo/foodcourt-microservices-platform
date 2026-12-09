const express = require('express');
const mongoose = require('mongoose');
const redis = require('../config/redis');
const verifyJwt = require('../middlewares/verifyJwt');
const {
  register,
  login,
  setup2fa,
  verify2fa,
  refresh,
  logout,
  getMe,
} = require('../controllers/authController');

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
    service: 'auth-rbac',
    timestamp: new Date().toISOString(),
    dependencies: {
      mongodb: mongoState,
      redis: redisState,
    },
  });
});

// Auth, 2FA & Token Endpoints
router.post('/register', register);
router.post('/login', login);
router.post('/2fa/setup', verifyJwt, setup2fa);
router.post('/2fa/verify', verify2fa);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.get('/me', verifyJwt, getMe);

module.exports = router;
