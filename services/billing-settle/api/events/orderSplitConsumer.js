const crypto = require('crypto');
const amqp = require('amqplib');
const mongoose = require('mongoose');
const Invoice = require('../models/Invoice');
const TaxConfig = require('../models/TaxConfig');

const CONFIG = {
  rabbitUrl:
    process.env.RABBITMQ_URL || 'amqp://fc_admin:fc_rabbit_secret_2026@rabbitmq:5672',
  exchangeName: process.env.RABBITMQ_EVENTS_EXCHANGE || 'fc.events',
  queueName: process.env.BILLING_ORDER_SPLIT_QUEUE || 'q.billing.order_split',
  routingKey: 'order.split',
  dlxExchange: process.env.RABBITMQ_DLX_EXCHANGE || 'fc.dlx',
  dlxRoutingKey: process.env.RABBITMQ_DLX_ROUTING_KEY || 'dlq.failed',
  prefetchCount: 10,
  reconnectDelayMs: 3000,
  defaultTaxRate: 0.05,
};

const state = {
  connection: null,
  channel: null,
  reconnectTimer: null,
  isStopping: false,
};

const generateInvoiceNumber = () => {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `INV-${datePart}-${randPart}`;
};

const roundMoney = (value) => Number(Number(value).toFixed(2));

const resolveTaxRate = async () => {
  try {
    const activeTax = await TaxConfig.findOne({ is_active: true }).sort({ updated_at: -1 });
    if (activeTax && typeof activeTax.tax_rate === 'number' && Number.isFinite(activeTax.tax_rate)) {
      return activeTax.tax_rate;
    }
  } catch (_) {
    // Use default tax rate when no active config is found or query fails
  }
  return CONFIG.defaultTaxRate;
};

const scheduleReconnect = () => {
  if (state.isStopping || state.reconnectTimer) return;

  state.reconnectTimer = setTimeout(() => {
    state.reconnectTimer = null;
    connectOrderSplitConsumer();
  }, CONFIG.reconnectDelayMs);
};

const buildInvoicePayload = async (payload, masterOrderId, masterOrderIdRaw) => {
  const subtotal = Number(payload.subtotal_amount);
  if (!Number.isFinite(subtotal) || subtotal < 0) {
    return null;
  }

  const taxRate = await resolveTaxRate();
  const roundedSubtotal = roundMoney(subtotal);
  const taxAmount = roundMoney(roundedSubtotal * taxRate);
  const totalAmount = roundMoney(roundedSubtotal + taxAmount);

  return {
    invoice_number: generateInvoiceNumber(),
    master_order_id: masterOrderId,
    order_number:
      payload.order_number || `ORD-${String(masterOrderIdRaw).slice(-6).toUpperCase()}`,
    table_code: payload.table_code ? String(payload.table_code).toUpperCase() : 'UNKNOWN',
    subtotal_amount: roundedSubtotal,
    tax_rate: taxRate,
    tax_amount: taxAmount,
    total_amount: totalAmount,
    status: 'UNPAID',
  };
};

const handleOrderSplitMessage = async (msg, ch) => {
  if (!msg) return;

  try {
    const parsed = JSON.parse(msg.content.toString('utf8'));
    const payload = parsed && parsed.data ? parsed.data : parsed;
    const masterOrderIdRaw = payload.master_order_id;

    if (!masterOrderIdRaw || !mongoose.Types.ObjectId.isValid(masterOrderIdRaw)) {
      console.warn(
        '[billing-settle] Invalid or missing master_order_id in order.split event, nacking without requeue'
      );
      ch.nack(msg, false, false);
      return;
    }

    const masterOrderId = new mongoose.Types.ObjectId(masterOrderIdRaw);

    const existingInvoice = await Invoice.findOne({ master_order_id: masterOrderId });
    if (existingInvoice) {
      console.log(
        `[billing-settle] Idempotent skip: invoice already exists for order ${masterOrderIdRaw}`
      );
      ch.ack(msg);
      return;
    }

    const invoiceDoc = await buildInvoicePayload(payload, masterOrderId, masterOrderIdRaw);
    if (!invoiceDoc) {
      console.warn('[billing-settle] Invalid subtotal_amount in order.split event');
      ch.nack(msg, false, false);
      return;
    }

    await Invoice.create(invoiceDoc);
    console.log(
      `[billing-settle] Created UNPAID invoice for order ${invoiceDoc.order_number} (subtotal=${invoiceDoc.subtotal_amount}, tax=${invoiceDoc.tax_amount}, total=${invoiceDoc.total_amount})`
    );
    ch.ack(msg);
  } catch (err) {
    if (err && err.code === 11000) {
      console.log('[billing-settle] Duplicate invoice race handled idempotently, acking message');
      ch.ack(msg);
      return;
    }
    console.error('[billing-settle] Error processing order.split message:', err.message);
    ch.nack(msg, false, true);
  }
};

const setupTopology = async (ch) => {
  await ch.assertExchange(CONFIG.exchangeName, 'topic', { durable: true });
  await ch.assertExchange(CONFIG.dlxExchange, 'direct', { durable: true });
  await ch.assertQueue(CONFIG.queueName, {
    durable: true,
    arguments: {
      'x-dead-letter-exchange': CONFIG.dlxExchange,
      'x-dead-letter-routing-key': CONFIG.dlxRoutingKey,
    },
  });
  await ch.bindQueue(CONFIG.queueName, CONFIG.exchangeName, CONFIG.routingKey);
  await ch.prefetch(CONFIG.prefetchCount);
};

const connectOrderSplitConsumer = async () => {
  if (state.isStopping) return;

  try {
    state.connection = await amqp.connect(CONFIG.rabbitUrl);

    state.connection.on('error', (err) => {
      console.error('[billing-settle] RabbitMQ consumer connection error:', err.message);
    });

    state.connection.on('close', () => {
      state.channel = null;
      state.connection = null;
      scheduleReconnect();
    });

    state.channel = await state.connection.createChannel();
    await setupTopology(state.channel);

    await state.channel.consume(
      CONFIG.queueName,
      (msg) => {
        handleOrderSplitMessage(msg, state.channel);
      },
      { noAck: false }
    );

    console.log(
      `[billing-settle] Consuming '${CONFIG.queueName}' bound to '${CONFIG.exchangeName}' (${CONFIG.routingKey})`
    );
  } catch (err) {
    console.error(
      '[billing-settle] Failed to connect order.split consumer, retrying in 3s:',
      err.message
    );
    scheduleReconnect();
  }
};

const startOrderSplitConsumer = async () => {
  state.isStopping = false;
  await connectOrderSplitConsumer();
};

const stopOrderSplitConsumer = async () => {
  state.isStopping = true;

  if (state.reconnectTimer) {
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = null;
  }

  try {
    if (state.channel) await state.channel.close();
    if (state.connection) await state.connection.close();
  } catch (_) {
    // Ignore close errors during shutdown
  } finally {
    state.channel = null;
    state.connection = null;
  }
};

module.exports = {
  startOrderSplitConsumer,
  stopOrderSplitConsumer,
};
