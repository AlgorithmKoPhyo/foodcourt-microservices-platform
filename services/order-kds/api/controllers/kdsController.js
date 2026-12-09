const crypto = require('crypto');
const mongoose = require('mongoose');
const MasterOrder = require('../models/MasterOrder');
const SubOrder = require('../models/SubOrder');
const OutboxEvent = require('../models/OutboxEvent');

const ALLOWED_TRANSITIONS = {
  PENDING_PAYMENT: ['ACCEPTED', 'PREPARING', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'READY', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['SERVED'],
  SERVED: [],
  CANCELLED: [],
};

const syncMasterOrderStatus = async (masterOrderId) => {
  const siblings = await SubOrder.find({ master_order_id: masterOrderId });
  if (!siblings.length) return;

  const statuses = siblings.map((s) => s.status);
  let nextMasterStatus = 'IN_PROGRESS';

  if (statuses.every((st) => st === 'CANCELLED')) {
    nextMasterStatus = 'CANCELLED';
  } else if (statuses.every((st) => st === 'SERVED' || st === 'CANCELLED')) {
    nextMasterStatus = 'COMPLETED';
  } else if (statuses.some((st) => st === 'READY' || st === 'SERVED')) {
    nextMasterStatus = 'PARTIALLY_READY';
  } else if (statuses.every((st) => st === 'PENDING_PAYMENT')) {
    nextMasterStatus = 'PENDING_PAYMENT';
  } else if (statuses.every((st) => st === 'ACCEPTED')) {
    nextMasterStatus = 'CONFIRMED';
  }

  await MasterOrder.updateOne({ _id: masterOrderId }, { $set: { status: nextMasterStatus } });
  return nextMasterStatus;
};

// PATCH /api/v1/kds/sub-orders/:id/status
const updateSubOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status: nextStatus } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid sub-order id format' });
    }

    if (!nextStatus || typeof nextStatus !== 'string') {
      return res.status(400).json({ success: false, message: 'status is required' });
    }

    const normalizedNext = nextStatus.trim().toUpperCase();
    const subOrder = await SubOrder.findById(id);
    if (!subOrder) {
      return res.status(404).json({ success: false, message: 'Sub-order not found' });
    }

    // Stall scope check when req.user is present
    if (req.user && ['UR-03', 'UR-04'].includes(req.user.role)) {
      if (!req.user.stallId || String(req.user.stallId) !== String(subOrder.stall_id)) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: sub-order belongs to a different stall',
        });
      }
    }

    const currentStatus = subOrder.status;
    if (currentStatus === normalizedNext) {
      return res.status(200).json({
        success: true,
        message: 'Sub-order already in requested status',
        data: { sub_order: subOrder },
      });
    }

    const allowedNext = ALLOWED_TRANSITIONS[currentStatus] || [];
    if (!allowedNext.includes(normalizedNext)) {
      return res.status(409).json({
        success: false,
        message: `Invalid KDS status transition from ${currentStatus} to ${normalizedNext}`,
        allowed_transitions: allowedNext,
      });
    }

    subOrder.status = normalizedNext;
    if (req.user && mongoose.Types.ObjectId.isValid(req.user.userId)) {
      subOrder.updated_by_user_id = new mongoose.Types.ObjectId(req.user.userId);
    }
    await subOrder.save();

    const masterStatus = await syncMasterOrderStatus(subOrder.master_order_id);

    await OutboxEvent.create({
      event_id: `evt_${crypto.randomUUID()}`,
      aggregate_type: 'SubOrder',
      aggregate_id: subOrder._id,
      routing_key: 'order.status_updated',
      status: 'PENDING',
      payload: {
        sub_order_id: subOrder._id.toString(),
        master_order_id: subOrder.master_order_id.toString(),
        order_number: subOrder.order_number,
        stall_id: subOrder.stall_id.toString(),
        table_code: subOrder.table_code,
        previous_status: currentStatus,
        status: subOrder.status,
        master_order_status: masterStatus,
      },
    });

    return res.status(200).json({
      success: true,
      message: `Sub-order status updated to ${subOrder.status}`,
      data: {
        sub_order: subOrder,
        master_order_status: masterStatus,
      },
    });
  } catch (err) {
    console.error('[order-kds] updateSubOrderStatus error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update sub-order status' });
  }
};

// GET /api/v1/queue/live
const getLiveQueue = async (req, res) => {
  try {
    const filter = {};

    if (req.query.stall_id) {
      if (!mongoose.Types.ObjectId.isValid(req.query.stall_id)) {
        return res.status(400).json({ success: false, message: 'Invalid stall_id query parameter' });
      }
      filter.stall_id = new mongoose.Types.ObjectId(req.query.stall_id);
    } else if (req.user && ['UR-03', 'UR-04'].includes(req.user.role) && req.user.stallId) {
      filter.stall_id = new mongoose.Types.ObjectId(req.user.stallId);
    }

    if (req.query.status) {
      filter.status = String(req.query.status).trim().toUpperCase();
    } else {
      filter.status = { $in: ['PENDING_PAYMENT', 'ACCEPTED', 'PREPARING', 'READY'] };
    }

    const queueItems = await SubOrder.find(filter).sort({ created_at: 1 });

    return res.status(200).json({
      success: true,
      count: queueItems.length,
      data: { queue: queueItems },
    });
  } catch (err) {
    console.error('[order-kds] getLiveQueue error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load live KDS queue' });
  }
};

module.exports = {
  updateSubOrderStatus,
  getLiveQueue,
};
