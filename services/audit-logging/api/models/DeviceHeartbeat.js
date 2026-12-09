const mongoose = require('mongoose');

const deviceHeartbeatSchema = new mongoose.Schema(
  {
    device_id: { type: String, required: true, unique: true, index: true },
    device_type: { type: String, default: 'pos_or_kds' },
    stall_id: { type: String, default: null },
    status: { type: String, default: 'ONLINE' },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    last_seen_at: { type: Date, default: Date.now, index: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

module.exports = mongoose.model('DeviceHeartbeat', deviceHeartbeatSchema);
