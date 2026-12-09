require('dotenv').config();
const http = require('http');
const app = require('./app');
const { connectDb } = require('./config/db');
const { startAuditConsumer } = require('./events/auditConsumer');

const PORT = Number(process.env.PORT || 4006);
const server = http.createServer(app);

const start = async () => {
  try {
    await connectDb();
    await startAuditConsumer();

    server.listen(PORT, () => {
      console.log(`[audit-logging] Listening on port ${PORT}`);
    });
  } catch (err) {
    console.error('[audit-logging] Startup failed:', err);
    process.exit(1);
  }
};

start();
