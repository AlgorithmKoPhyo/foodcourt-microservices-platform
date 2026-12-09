const crypto = require('crypto');

let amqp = null;
try {
  // eslint-disable-next-line global-require
  amqp = require('amqplib');
} catch (_) {
  amqp = null;
}

const EXCHANGE_NAME = process.env.RABBITMQ_EXCHANGE || 'fc.events';
const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://guest:guest@rabbitmq:5672';

let cachedConnection = null;
let cachedChannel = null;

const getChannel = async () => {
  if (!amqp) return null;
  if (cachedChannel) return cachedChannel;

  try {
    cachedConnection = await amqp.connect(RABBITMQ_URL);
    cachedConnection.on('error', () => {
      cachedConnection = null;
      cachedChannel = null;
    });
    cachedConnection.on('close', () => {
      cachedConnection = null;
      cachedChannel = null;
    });

    cachedChannel = await cachedConnection.createChannel();
    await cachedChannel.assertExchange(EXCHANGE_NAME, 'topic', { durable: true });
    return cachedChannel;
  } catch (err) {
    cachedConnection = null;
    cachedChannel = null;
    console.warn('[tenant-menu] RabbitMQ unavailable:', err.message);
    return null;
  }
};

const publishMenuEvent = async (routingKey, data) => {
  const payload = {
    event_id: crypto.randomUUID(),
    event_type: routingKey,
    occurred_at: new Date().toISOString(),
    producer: 'tenant-menu',
    data,
  };

  const ch = await getChannel();
  if (!ch) return { published: false, event_id: payload.event_id };

  try {
    ch.publish(
      EXCHANGE_NAME,
      routingKey,
      Buffer.from(JSON.stringify(payload)),
      { persistent: true, contentType: 'application/json' }
    );
    return { published: true, event_id: payload.event_id };
  } catch (err) {
    console.warn(`[tenant-menu] Failed to publish ${routingKey}:`, err.message);
    return { published: false, event_id: payload.event_id };
  }
};

module.exports = { publishMenuEvent };
