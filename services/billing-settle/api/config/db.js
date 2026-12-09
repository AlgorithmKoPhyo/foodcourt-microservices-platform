const mongoose = require('mongoose');

const connectDB = async () => {
  const uri =
    process.env.MONGO_URI_BILLING ||
    process.env.MONGO_URI_FC_BILLING ||
    process.env.MONGODB_URI_BILLING ||
    process.env.MONGO_URI ||
    process.env.MONGODB_URI;

  if (!uri) {
    throw new Error('MongoDB connection URI is not defined in environment variables');
  }

  await mongoose.connect(uri, {
    dbName: process.env.MONGO_DB_BILLING || 'fc_billing',
  });
  console.log('[billing-settle] Connected to MongoDB (fc_billing)');
};

module.exports = connectDB;
