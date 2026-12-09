const app = require('./app');
const connectDB = require('./config/db');
const { startOrderSplitConsumer, stopOrderSplitConsumer } = require('./events/orderSplitConsumer');

const PORT = Number(process.env.PORT || process.env.BILLING_SETTLE_PORT || 4004);

const startServer = async () => {
  try {
    await connectDB();
    await startOrderSplitConsumer();

    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`[billing-settle] Listening on port ${PORT}`);
    });

    const shutdown = async () => {
      await stopOrderSplitConsumer();
      server.close(() => process.exit(0));
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('[billing-settle] Failed to start server:', err);
    process.exit(1);
  }
};

startServer();
