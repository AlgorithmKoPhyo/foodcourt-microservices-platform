const mongoose = require('mongoose');

const promoVoucherSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    stall_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Stall',
      default: null,
    },
    discount_type: {
      type: String,
      enum: ['PERCENTAGE', 'FIXED_AMOUNT'],
      required: [true, 'discount_type is required'],
    },
    discount_value: {
      type: Number,
      required: [true, 'discount_value is required'],
      min: [0, 'discount_value cannot be negative'],
    },
    min_order_amount: {
      type: Number,
      default: 0,
      min: [0, 'min_order_amount cannot be negative'],
    },
    max_uses: {
      type: Number,
      default: null,
    },
    used_count: {
      type: Number,
      default: 0,
      min: 0,
    },
    starts_at: {
      type: Date,
      default: Date.now,
    },
    expires_at: {
      type: Date,
      required: [true, 'expires_at is required'],
    },
    is_active: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    autoIndex: false,
  }
);

module.exports = mongoose.model('PromoVoucher', promoVoucherSchema);
