const amqp = require('amqplib');

const RABBITMQ_URL =
  process.env.RABBITMQ_URL || 'amqp://fc_admin:fc_rabbit_secret_2026@rabbitmq:5672';
const EVENTS_EXCHANGE = process.env.RABBITMQ_EVENTS_EXCHANGE || 'fc.events';
const QUEUE_NAME = 'q.realtime.broadcast';

const startBroadcastConsumer = async (io) => {
  const conn = await amqp.connect(RABBITMQ_URL);
  const ch = await conn.createChannel();

  ch.on('error', (err) => {
    console.error('[realtime-notify] RabbitMQ channel error:', err.message);
  });

  await ch.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });

  await ch.assertQueue(QUEUE_NAME, {
    durable: true,
    arguments: {
      'x-message-ttl': 60000,
    },
  });

  await ch.bindQueue(QUEUE_NAME, EVENTS_EXCHANGE, '#');
  await ch.prefetch(20);

  console.log(`[realtime-notify] Consuming '${QUEUE_NAME}' bound to '${EVENTS_EXCHANGE}' (#)`);

  ch.consume(QUEUE_NAME, (msg) => {
    if (!msg) return;
    try {
      const raw = msg.content.toString('utf8');
      const parsed = JSON.parse(raw);
      const routingKey = msg.fields.routingKey || parsed.event || 'event';
      const payload = parsed.data || parsed;

      const rooms = new Set(['queue:court']);

      const stallId = payload.stall_id || payload.stallId;
      if (stallId) {
        rooms.add(`stall:${stallId}`);
      }
      if (Array.isArray(payload.sub_orders)) {
        for (const sub of payload.sub_orders) {
          if (sub && sub.stall_id) {
            rooms.add(`stall:${sub.stall_id}`);
          }
        }
      }

      const tableId = payload.table_id || payload.tableId || payload.table_code;
      if (tableId) {
        rooms.add(`table:${tableId}`);
      }

      const eventEnvelope = {
        event: routingKey,
        timestamp: parsed.timestamp || new Date().toISOString(),
        data: payload,
      };

      for (const room of rooms) {
        io.to(room).emit(routingKey, eventEnvelope);
      }

      ch.ack(msg);
    } catch (err) {
      console.error('[realtime-notify] Failed to process message:', err.message);
      ch.nack(msg, false, false);
    }
  });

  conn.on('close', () => {
    console.warn('[realtime-notify] RabbitMQ connection closed; reconnecting in 3s...');
    setTimeout(() => {
      startBroadcastConsumer(io).catch((err) =>
        console.error('[realtime-notify] Reconnect failed:', err.message)
      );
    }, 3000);
  });

  conn.on('error', (err) => {
    console.error('[realtime-notify] RabbitMQ connection error:', err.message);
  });
};

module.exports = {
  startBroadcastConsumer,
};
