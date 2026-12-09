const mongoose = require('mongoose');

const taxConfigSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    tax_rate: {
      type: Number,
      required: true,
      default: 0.05,
      min: 0,
      max: 1,
    },
    currency: {
      type: String,
      default: 'MMK',
      trim: true,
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

module.exports = mongoose.model('TaxConfig', taxConfigSchema);
