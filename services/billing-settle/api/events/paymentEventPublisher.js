const amqp = require('amqplib');

const RABBITMQ_URL =
  process.env.RABBITMQ_URL || 'amqp://fc_admin:fc_rabbit_secret_2026@rabbitmq:5672';
const EXCHANGE_NAME = process.env.RABBITMQ_EVENTS_EXCHANGE || 'fc.events';
const ROUTING_KEY = 'payment.confirmed';

const publishPaymentConfirmed = async (data) => {
  let conn = null;
  let ch = null;
  try {
    conn = await amqp.connect(RABBITMQ_URL);
    ch = await conn.createChannel();
    await ch.assertExchange(EXCHANGE_NAME, 'topic', { durable: true });

    const eventPayload = {
      event: ROUTING_KEY,
      timestamp: new Date().toISOString(),
      data,
    };

    ch.publish(EXCHANGE_NAME, ROUTING_KEY, Buffer.from(JSON.stringify(eventPayload)), {
      persistent: true,
      contentType: 'application/json',
    });
  } catch (err) {
    console.error('[billing-settle] Failed to publish payment.confirmed:', err.message);
  } finally {
    try {
      if (ch) await ch.close();
      if (conn) await conn.close();
    } catch (_) {
      // Ignore close errors
    }
  }
};

module.exports = {
  publishPaymentConfirmed,
};
