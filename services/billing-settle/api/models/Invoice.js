const mongoose = require('mongoose');

const INVOICE_STATUSES = ['UNPAID', 'PAID', 'CANCELLED', 'REFUNDED'];

const invoiceSchema = new mongoose.Schema(
  {
    invoice_number: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    master_order_id: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      unique: true,
      index: true,
    },
    order_number: {
      type: String,
      required: true,
      trim: true,
    },
    table_code: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    subtotal_amount: {
      type: Number,
      required: true,
      min: 0,
    },
    tax_rate: {
      type: Number,
      required: true,
      default: 0.05,
      min: 0,
    },
    tax_amount: {
      type: Number,
      required: true,
      min: 0,
    },
    total_amount: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: INVOICE_STATUSES,
      default: 'UNPAID',
      index: true,
    },
    paid_at: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    autoIndex: false,
  }
);

module.exports = mongoose.model('Invoice', invoiceSchema);
