const express = require('express');
const {
  postHeartbeat,
  listHeartbeats,
  listAuditLogs,
} = require('../controllers/auditController');

const router = express.Router();

router.post('/health-monitor/heartbeat', postHeartbeat);
router.get('/health-monitor/heartbeats', listHeartbeats);
router.get('/audit/logs', listAuditLogs);

module.exports = router;
