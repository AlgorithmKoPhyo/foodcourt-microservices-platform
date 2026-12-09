const mongoose = require('mongoose');

const MASTER_ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'IN_PROGRESS',
  'PARTIALLY_READY',
  'COMPLETED',
  'CANCELLED',
];

const orderItemSnapshotSchema = new mongoose.Schema(
  {
    menu_item_id: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    stall_id: {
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

const masterOrderSchema = new mongoose.Schema(
  {
    order_number: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    client_uuid: {
      type: String,
      required: [true, 'client_uuid is required for idempotency'],
      unique: true,
      trim: true,
    },
    table_code: {
      type: String,
      required: [true, 'table_code is required'],
      uppercase: true,
      trim: true,
    },
    customer_user_id: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    items: {
      type: [orderItemSnapshotSchema],
      validate: [(arr) => Array.isArray(arr) && arr.length > 0, 'Order must contain at least one item'],
    },
    subtotal_amount: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: MASTER_ORDER_STATUSES,
      default: 'PENDING_PAYMENT',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    autoIndex: false,
  }
);

module.exports = mongoose.model('MasterOrder', masterOrderSchema);
