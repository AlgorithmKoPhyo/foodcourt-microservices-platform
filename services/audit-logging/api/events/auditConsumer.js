const amqp = require('amqplib');
const AuditLog = require('../models/AuditLog');

const RABBITMQ_URL =
  process.env.RABBITMQ_URL || 'amqp://fc_admin:fc_rabbit_secret_2026@rabbitmq:5672';
const EVENTS_EXCHANGE = process.env.RABBITMQ_EVENTS_EXCHANGE || 'fc.events';
const DLX_EXCHANGE = process.env.RABBITMQ_DLX_EXCHANGE || 'fc.dlx';
const DLQ_ROUTING_KEY = process.env.RABBITMQ_DLQ_ROUTING_KEY || 'dlq.failed';
const QUEUE_NAME = 'q.audit.worm';

const startAuditConsumer = async () => {
  const conn = await amqp.connect(RABBITMQ_URL);
  const ch = await conn.createChannel();

  ch.on('error', (err) => {
    console.error('[audit-logging] RabbitMQ channel error:', err.message);
  });

  await ch.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
  await ch.assertExchange(DLX_EXCHANGE, 'direct', { durable: true });

  await ch.assertQueue(QUEUE_NAME, {
    durable: true,
    arguments: {
      'x-dead-letter-exchange': DLX_EXCHANGE,
      'x-dead-letter-routing-key': DLQ_ROUTING_KEY,
    },
  });

  await ch.bindQueue(QUEUE_NAME, EVENTS_EXCHANGE, '#');
  await ch.prefetch(50);

  console.log(`[audit-logging] Consuming '${QUEUE_NAME}' bound to '${EVENTS_EXCHANGE}' (#)`);

  ch.consume(QUEUE_NAME, async (msg) => {
    if (!msg) return;
    try {
      const raw = msg.content.toString('utf8');
      const parsed = JSON.parse(raw);
      const routingKey = msg.fields.routingKey || parsed.event || 'unknown.event';
      const data = parsed.data || parsed;

      await AuditLog.create({
        event_name: parsed.event || routingKey,
        routing_key: routingKey,
        service_source: parsed.source || parsed.service || data.service || 'event-bus',
        actor_id: data.actor_id || data.user_id || data.cashier_id || null,
        entity_type: data.entity_type || (data.order_id ? 'order' : data.invoice_id ? 'invoice' : null),
        entity_id: data.entity_id || data.order_id || data.invoice_id || data._id || null,
        payload: parsed,
        occurred_at: parsed.timestamp ? new Date(parsed.timestamp) : new Date(),
      });

      ch.ack(msg);
    } catch (err) {
      console.error('[audit-logging] Failed to persist audit log:', err.message);
      ch.nack(msg, false, false);
    }
  });

  conn.on('close', () => {
    console.warn('[audit-logging] RabbitMQ connection closed; reconnecting in 3s...');
    setTimeout(() => {
      startAuditConsumer().catch((err) =>
        console.error('[audit-logging] Reconnect failed:', err.message)
      );
    }, 3000);
  });

  conn.on('error', (err) => {
    console.error('[audit-logging] RabbitMQ connection error:', err.message);
  });
};

module.exports = { startAuditConsumer };
