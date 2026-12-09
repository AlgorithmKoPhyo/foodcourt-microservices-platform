const mongoose = require('mongoose');

const INVENTORY_REASON_TYPES = [
  'RESTOCK',
  'SOLD_OUT_86',
  'RESTORED_86',
  'PRICE_CHANGE',
  'ADJUSTMENT',
];

const inventoryLogSchema = new mongoose.Schema(
  {
    stall_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Stall',
      required: [true, 'stall_id is required'],
    },
    menu_item_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MenuItem',
      required: [true, 'menu_item_id is required'],
    },
    actor_user_id: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, 'actor_user_id is required'],
    },
    reason_type: {
      type: String,
      enum: INVENTORY_REASON_TYPES,
      required: [true, 'reason_type is required'],
    },
    previous_available: {
      type: Boolean,
      default: null,
    },
    current_available: {
      type: Boolean,
      default: null,
    },
    quantity_delta: {
      type: Number,
      default: 0,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
    autoIndex: false,
  }
);

module.exports = mongoose.model('InventoryLog', inventoryLogSchema);
