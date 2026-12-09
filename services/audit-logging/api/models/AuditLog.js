const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    event_name: { type: String, required: true, index: true },
    routing_key: { type: String, required: true, index: true },
    service_source: { type: String, default: 'unknown' },
    actor_id: { type: String, default: null },
    entity_type: { type: String, default: null },
    entity_id: { type: String, default: null },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    occurred_at: { type: Date, default: Date.now, index: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
  }
);

// WORM (Write-Once-Read-Many) enforcement: block updates and deletes
const blockMutation = function (next) {
  next(new Error('Audit logs are immutable (WORM) and cannot be modified or deleted.'));
};

auditLogSchema.pre('updateOne', blockMutation);
auditLogSchema.pre('updateMany', blockMutation);
auditLogSchema.pre('findOneAndUpdate', blockMutation);
auditLogSchema.pre('replaceOne', blockMutation);
auditLogSchema.pre('deleteOne', blockMutation);
auditLogSchema.pre('deleteMany', blockMutation);
auditLogSchema.pre('findOneAndDelete', blockMutation);

module.exports = mongoose.model('AuditLog', auditLogSchema);
