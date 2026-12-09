const app = require('./app');
const connectDB = require('./config/db');
const { startOutboxRelayWorker, stopOutboxRelayWorker } = require('./events/outboxRelayWorker');

const PORT = Number(process.env.PORT || process.env.ORDER_KDS_PORT || 4003);

const startServer = async () => {
  try {
    await connectDB();
    startOutboxRelayWorker();

    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`[order-kds] Listening on port ${PORT}`);
    });

    const shutdown = async () => {
      await stopOutboxRelayWorker();
      server.close(() => process.exit(0));
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('[order-kds] Failed to start server:', err);
    process.exit(1);
  }
};

startServer();
