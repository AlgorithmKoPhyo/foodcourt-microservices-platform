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
    console.warn('[auth-rbac] RabbitMQ unavailable for event publish:', err.message);
    return null;
  }
};

const publishLoginSuccess = async ({ user, ipAddress = null }) => {
  const eventPayload = {
    event_id: crypto.randomUUID(),
    event_type: 'auth.login_success',
    occurred_at: new Date().toISOString(),
    producer: 'auth-rbac',
    data: {
      user_id: user._id.toString(),
      email: user.email,
      role: user.role,
      stall_id: user.stall_id ? user.stall_id.toString() : null,
      ip_address: ipAddress,
    },
  };

  const ch = await getChannel();
  if (!ch) {
    return { published: false, event_id: eventPayload.event_id };
  }

  try {
    ch.publish(
      EXCHANGE_NAME,
      'auth.login_success',
      Buffer.from(JSON.stringify(eventPayload)),
      { persistent: true, contentType: 'application/json' }
    );
    return { published: true, event_id: eventPayload.event_id };
  } catch (err) {
    console.warn('[auth-rbac] Failed to publish auth.login_success:', err.message);
    return { published: false, event_id: eventPayload.event_id };
  }
};

module.exports = {
  publishLoginSuccess,
};
