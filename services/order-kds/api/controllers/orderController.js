const crypto = require('crypto');
const mongoose = require('mongoose');
const MasterOrder = require('../models/MasterOrder');
const SubOrder = require('../models/SubOrder');
const OutboxEvent = require('../models/OutboxEvent');

const generateOrderNumber = () => {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${datePart}-${randPart}`;
};

// POST /api/v1/orders
const createOrder = async (req, res) => {
  const { client_uuid, table_code, items, metadata } = req.body;

  if (!client_uuid || typeof client_uuid !== 'string' || !client_uuid.trim()) {
    return res.status(400).json({
      success: false,
      message: 'client_uuid is required for idempotent order creation',
    });
  }

  if (!table_code || typeof table_code !== 'string' || !table_code.trim()) {
    return res.status(400).json({
      success: false,
      message: 'table_code is required',
    });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'items array must contain at least one item',
    });
  }

  const normalizedUuid = client_uuid.trim();
  const normalizedTable = table_code.trim().toUpperCase();

  try {
    // 1. Idempotency check by client_uuid
    const existingOrder = await MasterOrder.findOne({ client_uuid: normalizedUuid });
    if (existingOrder) {
      const existingSubOrders = await SubOrder.find({ master_order_id: existingOrder._id }).sort({ created_at: 1 });
      return res.status(200).json({
        success: true,
        idempotent_replay: true,
        message: 'Existing order returned for duplicate client_uuid',
        data: {
          master_order: existingOrder,
          sub_orders: existingSubOrders,
        },
      });
    }

    // 2. Validate & normalize items + group by stall_id
    const normalizedItems = [];
    const groupedByStall = new Map();
    let subtotalAmount = 0;

    for (const rawItem of items) {
      const { menu_item_id, stall_id, name, unit_price, quantity, notes } = rawItem || {};

      if (!mongoose.Types.ObjectId.isValid(menu_item_id) || !mongoose.Types.ObjectId.isValid(stall_id)) {
        return res.status(400).json({
          success: false,
          message: 'Each item requires valid menu_item_id and stall_id ObjectIds',
        });
      }

      const qty = Number(quantity);
      const price = Number(unit_price);
      if (!name || !Number.isFinite(qty) || qty < 1 || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({
          success: false,
          message: 'Each item requires name, valid quantity (>= 1), and non-negative unit_price',
        });
      }

      const lineTotal = Number((price * qty).toFixed(2));
      subtotalAmount = Number((subtotalAmount + lineTotal).toFixed(2));

      const normalizedItem = {
        menu_item_id: new mongoose.Types.ObjectId(menu_item_id),
        stall_id: new mongoose.Types.ObjectId(stall_id),
        name: String(name).trim(),
        unit_price: price,
        quantity: qty,
        line_total: lineTotal,
        notes: notes ? String(notes).trim() : '',
      };

      normalizedItems.push(normalizedItem);

      const stallKey = String(stall_id);
      if (!groupedByStall.has(stallKey)) {
        groupedByStall.set(stallKey, {
          stall_id: new mongoose.Types.ObjectId(stall_id),
          items: [],
          stall_subtotal: 0,
        });
      }

      const group = groupedByStall.get(stallKey);
      group.items.push({
        menu_item_id: normalizedItem.menu_item_id,
        name: normalizedItem.name,
        unit_price: normalizedItem.unit_price,
        quantity: normalizedItem.quantity,
        line_total: normalizedItem.line_total,
        notes: normalizedItem.notes,
      });
      group.stall_subtotal = Number((group.stall_subtotal + lineTotal).toFixed(2));
    }

    const orderNumber = generateOrderNumber();
    const customerUserId =
      req.user && mongoose.Types.ObjectId.isValid(req.user.userId)
        ? new mongoose.Types.ObjectId(req.user.userId)
        : null;

    // 3. Execute atomic creation (using rs0 transaction when available)
    const persistOrderGraph = async (session) => {
      const sessionOpts = session ? { session } : {};

      const [masterOrder] = await MasterOrder.create(
        [
          {
            order_number: orderNumber,
            client_uuid: normalizedUuid,
            table_code: normalizedTable,
            customer_user_id: customerUserId,
            items: normalizedItems,
            subtotal_amount: subtotalAmount,
            status: 'PENDING_PAYMENT',
            metadata: metadata && typeof metadata === 'object' ? metadata : {},
          },
        ],
        sessionOpts
      );

      const subOrderDocs = Array.from(groupedByStall.values()).map((group) => ({
        master_order_id: masterOrder._id,
        order_number: masterOrder.order_number,
        stall_id: group.stall_id,
        table_code: normalizedTable,
        items: group.items,
        stall_subtotal: group.stall_subtotal,
        status: 'PENDING_PAYMENT',
      }));

      const createdSubOrders = await SubOrder.insertMany(subOrderDocs, sessionOpts);

      const [outboxEvent] = await OutboxEvent.create(
        [
          {
            event_id: `evt_${crypto.randomUUID()}`,
            aggregate_type: 'MasterOrder',
            aggregate_id: masterOrder._id,
            routing_key: 'order.split',
            status: 'PENDING',
            payload: {
              master_order_id: masterOrder._id.toString(),
              order_number: masterOrder.order_number,
              client_uuid: masterOrder.client_uuid,
              table_code: masterOrder.table_code,
              subtotal_amount: masterOrder.subtotal_amount,
              sub_orders: createdSubOrders.map((sub) => ({
                sub_order_id: sub._id.toString(),
                stall_id: sub.stall_id.toString(),
                stall_subtotal: sub.stall_subtotal,
                status: sub.status,
                items: sub.items,
              })),
            },
          },
        ],
        sessionOpts
      );

      return { masterOrder, createdSubOrders, outboxEvent };
    };

    let result;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        result = await persistOrderGraph(session);
      });
    } catch (txErr) {
      const isTxUnsupported =
        txErr.message &&
        (txErr.message.includes('Transaction numbers are only allowed on a replica set member') ||
          txErr.message.includes('transactions are not supported'));

      if (!isTxUnsupported) {
        throw txErr;
      }
      result = await persistOrderGraph(null);
    } finally {
      await session.endSession();
    }

    return res.status(201).json({
      success: true,
      idempotent_replay: false,
      message: 'Master order split into stall sub-orders and queued in outbox',
      data: {
        master_order: result.masterOrder,
        sub_orders: result.createdSubOrders,
        outbox_event_id: result.outboxEvent.event_id,
      },
    });
  } catch (err) {
    if (err && err.code === 11000 && err.keyPattern && err.keyPattern.client_uuid) {
      const existingOrder = await MasterOrder.findOne({ client_uuid: normalizedUuid });
      if (existingOrder) {
        const existingSubOrders = await SubOrder.find({ master_order_id: existingOrder._id }).sort({ created_at: 1 });
        return res.status(200).json({
          success: true,
          idempotent_replay: true,
          message: 'Existing order returned for concurrent duplicate client_uuid',
          data: {
            master_order: existingOrder,
            sub_orders: existingSubOrders,
          },
        });
      }
    }

    console.error('[order-kds] createOrder error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to create order',
    });
  }
};

// GET /api/v1/orders/:orderId
const getOrderById = async (req, res) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({ success: false, message: 'Invalid orderId format' });
    }

    const masterOrder = await MasterOrder.findById(orderId);
    if (!masterOrder) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const subOrders = await SubOrder.find({ master_order_id: masterOrder._id }).sort({ created_at: 1 });
    return res.status(200).json({
      success: true,
      data: {
        master_order: masterOrder,
        sub_orders: subOrders,
      },
    });
  } catch (err) {
    console.error('[order-kds] getOrderById error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch order' });
  }
};

module.exports = {
  createOrder,
  getOrderById,
};
