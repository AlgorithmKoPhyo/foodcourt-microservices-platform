const mongoose = require('mongoose');

const zReportSchema = new mongoose.Schema(
  {
    report_date: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    gross_sales: {
      type: Number,
      required: true,
      default: 0,
    },
    total_tax: {
      type: Number,
      required: true,
      default: 0,
    },
    net_collected: {
      type: Number,
      required: true,
      default: 0,
    },
    total_invoices: {
      type: Number,
      required: true,
      default: 0,
    },
    breakdown_by_method: {
      CASH: { type: Number, default: 0 },
      MMQR: { type: Number, default: 0 },
      WALLET: { type: Number, default: 0 },
    },
    report_s3_url: {
      type: String,
      default: null,
    },
    generated_by_user_id: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    autoIndex: false,
  }
);

module.exports = mongoose.model('ZReport', zReportSchema);
