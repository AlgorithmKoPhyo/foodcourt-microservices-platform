const mongoose = require('mongoose');

const PAYMENT_METHODS = ['CASH', 'MMQR', 'WALLET'];
const PAYMENT_STATUSES = ['CONFIRMED', 'FAILED', 'REFUNDED'];

const paymentSchema = new mongoose.Schema(
  {
    idempotency_key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    invoice_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      required: true,
      index: true,
    },
    master_order_id: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    method: {
      type: String,
      enum: PAYMENT_METHODS,
      required: true,
    },
    amount_paid: {
      type: Number,
      required: true,
      min: 0,
    },
    provider_ref: {
      type: String,
      default: null,
      trim: true,
    },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'CONFIRMED',
    },
    cashier_user_id: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    confirmed_at: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    autoIndex: false,
  }
);

module.exports = mongoose.model('Payment', paymentSchema);
