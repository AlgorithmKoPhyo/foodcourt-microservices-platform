const mongoose = require('mongoose');

const SUB_ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'SERVED',
  'CANCELLED',
];

const subOrderItemSchema = new mongoose.Schema(
  {
    menu_item_id: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    unit_price: {
      type: Number,
      required: true,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    line_total: {
      type: Number,
      required: true,
      min: 0,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: false }
);

const subOrderSchema = new mongoose.Schema(
  {
    master_order_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MasterOrder',
      required: true,
      index: true,
    },
    order_number: {
      type: String,
      required: true,
      trim: true,
    },
    stall_id: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    table_code: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    items: {
      type: [subOrderItemSchema],
      validate: [(arr) => Array.isArray(arr) && arr.length > 0, 'SubOrder must have at least one item'],
    },
    stall_subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: SUB_ORDER_STATUSES,
      default: 'PENDING_PAYMENT',
    },
    updated_by_user_id: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    autoIndex: false,
  }
);

module.exports = mongoose.model('SubOrder', subOrderSchema);
