const mongoose = require('mongoose');

const menuItemSchema = new mongoose.Schema(
  {
    stall_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Stall',
      required: [true, 'stall_id is required'],
    },
    name: {
      type: String,
      required: [true, 'Menu item name is required'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [0, 'Price cannot be negative'],
    },
    currency: {
      type: String,
      default: 'MMK',
      uppercase: true,
    },
    is_available: {
      type: Boolean,
      default: true,
    },
    prep_time_mins: {
      type: Number,
      default: 10,
      min: 1,
    },
    image_url: {
      type: String,
      default: null,
    },
    tags: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    autoIndex: false,
  }
);

module.exports = mongoose.model('MenuItem', menuItemSchema);
