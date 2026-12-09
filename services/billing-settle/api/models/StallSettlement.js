const mongoose = require('mongoose');

const SETTLEMENT_STATUSES = ['PENDING', 'SETTLED'];

const stallSettlementSchema = new mongoose.Schema(
  {
    stall_id: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    period_key: {
      type: String,
      required: true,
      trim: true,
    },
    gross_suborder_amount: {
      type: Number,
      required: true,
      default: 0,
    },
    commission_rate: {
      type: Number,
      required: true,
      default: 0.15,
    },
    commission_amount: {
      type: Number,
      required: true,
      default: 0,
    },
    net_payout_amount: {
      type: Number,
      required: true,
      default: 0,
    },
    status: {
      type: String,
      enum: SETTLEMENT_STATUSES,
      default: 'PENDING',
    },
    settled_at: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    autoIndex: false,
  }
);

stallSettlementSchema.index({ stall_id: 1, period_key: 1 }, { unique: true });

module.exports = mongoose.model('StallSettlement', stallSettlementSchema);
