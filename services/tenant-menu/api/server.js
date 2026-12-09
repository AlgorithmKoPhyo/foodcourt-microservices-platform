require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');

const PORT = process.env.PORT_TENANT_MENU || process.env.PORT || 4002;

const start = async () => {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`[tenant-menu] Listening on port ${PORT}`);
    });
  } catch (err) {
    console.error('[tenant-menu] Startup failed:', err);
    process.exit(1);
  }
};

start();
