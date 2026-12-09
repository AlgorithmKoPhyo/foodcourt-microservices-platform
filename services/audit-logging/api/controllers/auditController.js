const DeviceHeartbeat = require('../models/DeviceHeartbeat');
const AuditLog = require('../models/AuditLog');

const postHeartbeat = async (req, res) => {
  try {
    const { device_id, device_type, stall_id, status, meta } = req.body || {};
    if (!device_id || typeof device_id !== 'string') {
      return res.status(400).json({ success: false, message: 'device_id is required' });
    }

    const now = new Date();
    const record = await DeviceHeartbeat.findOneAndUpdate(
      { device_id: device_id.trim() },
      {
        $set: {
          device_type: device_type || 'pos_or_kds',
          stall_id: stall_id || null,
          status: status || 'ONLINE',
          meta: meta || {},
          last_seen_at: now,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({
      success: true,
      heartbeat: record,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

const listHeartbeats = async (req, res) => {
  try {
    const items = await DeviceHeartbeat.find({}).sort({ last_seen_at: -1 }).limit(100);
    return res.status(200).json({ success: true, count: items.length, heartbeats: items });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

const listAuditLogs = async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit || 50), 200);
    const logs = await AuditLog.find({}).sort({ created_at: -1 }).limit(limit);
    return res.status(200).json({ success: true, count: logs.length, logs });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  postHeartbeat,
  listHeartbeats,
  listAuditLogs,
};
