require('dotenv').config();
const http = require('http');
const app = require('./app');
const connectDB = require('./config/db');
const redis = require('./config/redis');

const PORT = process.env.PORT || 4001;

const startServer = async () => {
  try {
    await connectDB();

    const server = http.createServer(app);
    server.listen(PORT, () => {
      console.log(`[auth-rbac] Server running on port ${PORT}`);
    });

    // Graceful Shutdown
    const shutdown = async (signal) => {
      console.log(`[auth-rbac] ${signal} received. Shutting down gracefully...`);
      server.close(async () => {
        await redis.quit();
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    console.error('[auth-rbac] Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();