const mongoose = require('mongoose');

const tableQrSchema = new mongoose.Schema(
  {
    table_code: {
      type: String,
      required: [true, 'table_code is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    zone: {
      type: String,
      default: 'MAIN_HALL',
      trim: true,
    },
    seats: {
      type: Number,
      default: 4,
      min: 1,
    },
    qr_token: {
      type: String,
      required: [true, 'qr_token is required'],
      unique: true,
    },
    qr_image_url: {
      type: String,
      default: null,
    },
    qr_s3_key: {
      type: String,
      default: null,
    },
    is_active: {
      type: Boolean,
      default: true,
    },
    expires_at: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    autoIndex: false,
  }
);

module.exports = mongoose.model('TableQr', tableQrSchema);
