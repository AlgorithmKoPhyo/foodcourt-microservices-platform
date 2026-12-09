const mongoose = require('mongoose');

const refreshTokenSchema = new mongoose.Schema(
  {
    token_hash: {
      type: String,
      required: [true, 'Token hash is required'],
      unique: true,
    },
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
    },
    expires_at: {
      type: Date,
      required: [true, 'Expiration date is required'],
    },
    revoked: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
    autoIndex: false,
  }
);

module.exports = mongoose.model('RefreshToken', refreshTokenSchema);
