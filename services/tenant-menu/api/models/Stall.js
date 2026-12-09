const mongoose = require('mongoose');

const STALL_STATUSES = ['OPEN', 'CLOSED', 'SUSPENDED'];

const stallSchema = new mongoose.Schema(
  {
    stall_code: {
      type: String,
      required: [true, 'Stall code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: [true, 'Stall name is required'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    cuisine_type: {
      type: String,
      required: [true, 'Cuisine type is required'],
      trim: true,
    },
    owner_user_id: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, 'Owner user ID is required'],
    },
    status: {
      type: String,
      enum: STALL_STATUSES,
      default: 'OPEN',
    },
    commission_rate: {
      type: Number,
      default: 0.15,
      min: 0,
      max: 1,
    },
    logo_url: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    autoIndex: false,
  }
);

module.exports = mongoose.model('Stall', stallSchema);
