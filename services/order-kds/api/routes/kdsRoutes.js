const express = require('express');
const { updateSubOrderStatus, getLiveQueue } = require('../controllers/kdsController');

const router = express.Router();

router.patch('/kds/sub-orders/:id/status', updateSubOrderStatus);
router.get('/queue/live', getLiveQueue);

module.exports = router;
