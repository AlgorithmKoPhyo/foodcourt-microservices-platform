const express = require('express');
const {
  confirmPayment,
  getZReport,
  createSettlement,
  listSettlements,
} = require('../controllers/billingController');

const router = express.Router();

router.post('/payments/confirm', confirmPayment);
router.get('/reports/z-report', getZReport);
router.post('/settlements', createSettlement);
router.get('/settlements', listSettlements);

module.exports = router;
