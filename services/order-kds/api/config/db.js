const mongoose = require('mongoose');

const connectDB = async () => {
  const uri =
    process.env.MONGO_URI_ORDERS ||
    process.env.MONGO_URI_FC_ORDERS ||
    process.env.MONGODB_URI_ORDERS ||
    process.env.MONGO_URI ||
    process.env.MONGODB_URI;

  if (!uri) {
    throw new Error('MongoDB connection URI is not defined in environment variables');
  }

  await mongoose.connect(uri, {
    dbName: process.env.MONGO_DB_ORDERS || 'fc_orders',
  });
  console.log('[order-kds] Connected to MongoDB (fc_orders)');
};

module.exports = connectDB;
