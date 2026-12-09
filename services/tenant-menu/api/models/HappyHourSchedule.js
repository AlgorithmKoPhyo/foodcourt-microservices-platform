const mongoose = require('mongoose');

const happyHourScheduleSchema = new mongoose.Schema(
  {
    stall_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Stall',
      required: [true, 'stall_id is required'],
    },
    title: {
      type: String,
      required: [true, 'title is required'],
      trim: true,
    },
    discount_percent: {
      type: Number,
      required: [true, 'discount_percent is required'],
      min: [1, 'Discount must be at least 1%'],
      max: [90, 'Discount cannot exceed 90%'],
    },
    days_of_week: {
      type: [Number],
      default: [0, 1, 2, 3, 4, 5, 6],
    },
    start_time: {
      type: String,
      required: [true, 'start_time (HH:mm) is required'],
      trim: true,
    },
    end_time: {
      type: String,
      required: [true, 'end_time (HH:mm) is required'],
      trim: true,
    },
    applicable_item_ids: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'MenuItem',
      default: [],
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

module.exports = mongoose.model('HappyHourSchedule', happyHourScheduleSchema);
