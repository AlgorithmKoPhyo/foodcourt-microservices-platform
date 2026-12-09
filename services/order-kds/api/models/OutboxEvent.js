const mongoose = require('mongoose');

const OUTBOX_STATUSES = ['PENDING', 'PUBLISHED', 'FAILED'];

const outboxEventSchema = new mongoose.Schema(
  {
    event_id: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    aggregate_type: {
      type: String,
      required: true,
      default: 'MasterOrder',
      trim: true,
    },
    aggregate_id: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    routing_key: {
      type: String,
      required: true,
      trim: true,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    status: {
      type: String,
      enum: OUTBOX_STATUSES,
      default: 'PENDING',
      index: true,
    },
    retry_count: {
      type: Number,
      default: 0,
      min: 0,
    },
    last_error: {
      type: String,
      default: null,
    },
    published_at: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    autoIndex: false,
  }
);

module.exports = mongoose.model('OutboxEvent', outboxEventSchema);
