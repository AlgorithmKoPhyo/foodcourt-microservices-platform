const mongoose = require('mongoose');

const ROLES = ['UR-01', 'UR-02', 'UR-03', 'UR-04', 'UR-05', 'UR-06', 'UR-07'];
const STALL_SCOPED_ROLES = ['UR-03', 'UR-04'];

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password_hash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
    },
    full_name: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
    },
    role: {
      type: String,
      enum: {
        values: ROLES,
        message: 'Invalid role code',
      },
      default: 'UR-01',
    },
    stall_id: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      validate: {
        validator: function (val) {
          if (STALL_SCOPED_ROLES.includes(this.role)) {
            return val !== null && val !== undefined;
          }
          return true;
        },
        message: 'stall_id is required for UR-03 (Stall Owner) and UR-04 (Stall KDS Staff)',
      },
    },
    totp_secret_enc: {
      type: String,
      default: null,
      select: false,
    },
    is_2fa_enabled: {
      type: Boolean,
      default: false,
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

module.exports = mongoose.model('User', userSchema);
