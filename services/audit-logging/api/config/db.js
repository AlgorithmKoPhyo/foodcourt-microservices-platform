const mongoose = require('mongoose');

const MONGO_URI =
  process.env.MONGO_URI ||
  process.env.AUDIT_MONGO_URI ||
  'mongodb://mongodb:27017/fc_audit';

const connectDb = async () => {
  mongoose.set('strictQuery', true);
  await mongoose.connect(MONGO_URI);
  console.log(`[audit-logging] Connected to MongoDB (${MONGO_URI})`);
};

module.exports = { connectDb };
