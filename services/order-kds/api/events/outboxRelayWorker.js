const amqp = require('amqplib');
const OutboxEvent = require('../models/OutboxEvent');

const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://guest:guest@rabbitmq:5672';
const EXCHANGE_NAME = process.env.RABBITMQ_EVENTS_EXCHANGE || 'fc.events';
const POLL_INTERVAL_MS = Number(process.env.OUTBOX_POLL_INTERVAL_MS || 2000);
const BATCH_SIZE = Number(process.env.OUTBOX_BATCH_SIZE || 25);

let connection = null;
let channel = null;
let pollTimer = null;
let isProcessing = false;

const ensureChannel = async () => {
  if (channel) return channel;

  connection = await amqp.connect(RABBITMQ_URL);
  connection.on('error', (err) => {
    console.error('[order-kds] RabbitMQ connection error:', err.message);
    channel = null;
    connection = null;
  });
  connection.on('close', () => {
    console.warn('[order-kds] RabbitMQ connection closed, will reconnect on next poll');
    channel = null;
    connection = null;
  });

  channel = await connection.createConfirmChannel();
  await channel.assertExchange(EXCHANGE_NAME, 'topic', { durable: true });
  return channel;
};

const publishSingleOutboxEvent = async (ch, evt) => {
  const envelope = {
    event_id: evt.event_id,
    event_type: evt.routing_key,
    aggregate_type: evt.aggregate_type,
    aggregate_id: String(evt.aggregate_id),
    occurred_at: evt.created_at ? new Date(evt.created_at).toISOString() : new Date().toISOString(),
    data: evt.payload,
  };

  const payloadBuffer = Buffer.from(JSON.stringify(envelope));

  return new Promise((resolve, reject) => {
    ch.publish(
      EXCHANGE_NAME,
      evt.routing_key,
      payloadBuffer,
      {
        persistent: true,
        contentType: 'application/json',
        messageId: evt.event_id,
        timestamp: Math.floor(Date.now() / 1000),
      },
      (err) => {
        if (err) return reject(err);
        return resolve();
      }
    );
  });
};

const processPendingOutboxBatch = async () => {
  if (isProcessing) return;
  isProcessing = true;

  try {
    const pendingEvents = await OutboxEvent.find({
      status: 'PENDING',
      retry_count: { $lt: 10 },
    })
      .sort({ created_at: 1 })
      .limit(BATCH_SIZE);

    if (pendingEvents.length === 0) return;

    const ch = await ensureChannel();

    for (const evt of pendingEvents) {
      try {
        await publishSingleOutboxEvent(ch, evt);
        await OutboxEvent.updateOne(
          { _id: evt._id, status: 'PENDING' },
          {
            $set: {
              status: 'PUBLISHED',
              published_at: new Date(),
              last_error: null,
            },
          }
        );
        console.log(`[order-kds] Outbox published: ${evt.routing_key} (${evt.event_id})`);
      } catch (pubErr) {
        const nextRetry = (evt.retry_count || 0) + 1;
        await OutboxEvent.updateOne(
          { _id: evt._id },
          {
            $set: {
              retry_count: nextRetry,
              status: nextRetry >= 10 ? 'FAILED' : 'PENDING',
              last_error: pubErr.message,
            },
          }
        );
        console.error(`[order-kds] Outbox publish error (${evt.event_id}):`, pubErr.message);
      }
    }
  } catch (err) {
    console.error('[order-kds] Outbox poll cycle error:', err.message);
  } finally {
    isProcessing = false;
  }
};

const startOutboxRelayWorker = () => {
  if (pollTimer) return;
  console.log(`[order-kds] Starting Outbox Relay Worker (interval=${POLL_INTERVAL_MS}ms)`);
  processPendingOutboxBatch();
  pollTimer = setInterval(processPendingOutboxBatch, POLL_INTERVAL_MS);
};

const stopOutboxRelayWorker = async () => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  try {
    if (channel) await channel.close();
    if (connection) await connection.close();
  } catch (_) {
    // ignore close errors on shutdown
  } finally {
    channel = null;
    connection = null;
  }
};

module.exports = {
  startOutboxRelayWorker,
  stopOutboxRelayWorker,
  processPendingOutboxBatch,
};
