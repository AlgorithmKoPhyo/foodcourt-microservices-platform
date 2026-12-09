const mongoose = require('mongoose');

const connectDB = async () => {
  const uri =
    process.env.MONGO_URI_TENANT_MENU ||
    process.env.MONGO_URI_FC_TENANT_MENU ||
    process.env.MONGODB_URI_TENANT_MENU ||
    process.env.MONGO_URI ||
    process.env.MONGODB_URI;

  if (!uri) {
    throw new Error('MongoDB connection URI is not defined in environment variables');
  }

  await mongoose.connect(uri, {
    dbName: process.env.MONGO_DB_TENANT_MENU || 'fc_tenant_menu',
  });
  console.log('[tenant-menu] Connected to MongoDB (fc_tenant_menu)');
};

module.exports = connectDB;
