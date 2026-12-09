const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const {
  issueTokenPair,
  rotateRefreshToken,
  revokeRefreshToken,
} = require('../services/tokenService');
const {
  generateTotpSecret,
  verifyTotpCode,
  buildOtpAuthUri,
} = require('../services/totpService');
const { publishLoginSuccess } = require('../events/authEventPublisher');

const PRIVILEGED_PROVISIONERS = ['UR-06', 'UR-07'];
const STALL_SCOPED_ROLES = ['UR-03', 'UR-04'];
const TWO_FA_REQUIRED_ROLES = ['UR-05', 'UR-07'];

const getSecretKey = () => {
  const raw = process.env.TOTP_ENC_KEY || process.env.JWT_ACCESS_SECRET || 'fallback-dev-totp-key';
  return crypto.createHash('sha256').update(raw).digest();
};

const encryptSecret = (plainText) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getSecretKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
};

const decryptSecret = (cipherText) => {
  if (!cipherText || typeof cipherText !== 'string') return null;
  const parts = cipherText.split(':');
  if (parts.length !== 3) return null;
  const iv = Buffer.from(parts[0], 'hex');
  const authTag = Buffer.from(parts[1], 'hex');
  const encrypted = Buffer.from(parts[2], 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getSecretKey(), iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
};

const extractOptionalActor = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(authHeader.slice(7).trim(), process.env.JWT_ACCESS_SECRET);
  } catch (_) {
    return null;
  }
};

const completeLoginSession = async (req, res, user) => {
  const { accessToken, refreshToken } = await issueTokenPair(user);
  const ipAddress = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || null;

  await publishLoginSuccess({ user, ipAddress });

  return res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      requires_2fa: false,
      access_token: accessToken,
      refresh_token: refreshToken,
      user: {
        id: user._id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        stall_id: user.stall_id,
        is_2fa_enabled: user.is_2fa_enabled,
      },
    },
  });
};

// POST /api/v1/auth/register
const register = async (req, res) => {
  try {
    const { email, password, full_name, role, stall_id } = req.body;

    if (!email || typeof email !== 'string' || !password || typeof password !== 'string' || !full_name || typeof full_name !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'email, password, and full_name are required',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long',
        errors: [{ field: 'password', reason: 'Minimum length is 8' }],
      });
    }

    const targetRole = role || 'UR-01';

    if (targetRole !== 'UR-01') {
      const actor = extractOptionalActor(req);
      if (!actor || !PRIVILEGED_PROVISIONERS.includes(actor.role)) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: only UR-06 (Manager) or UR-07 (Super Admin) can provision staff/vendor roles',
          errors: [{ field: 'role', reason: `Cannot self-register as ${targetRole}` }],
        });
      }
    }

    if (STALL_SCOPED_ROLES.includes(targetRole)) {
      if (!stall_id || !mongoose.Types.ObjectId.isValid(stall_id)) {
        return res.status(400).json({
          success: false,
          message: 'Valid stall_id is required for UR-03 and UR-04',
          errors: [{ field: 'stall_id', reason: 'Required valid ObjectId' }],
        });
      }
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Email is already registered',
        errors: [{ field: 'email', reason: 'Duplicate email' }],
      });
    }

    const password_hash = await bcrypt.hash(password, 10);

    const user = await User.create({
      email: normalizedEmail,
      password_hash,
      full_name: full_name.trim(),
      role: targetRole,
      stall_id: STALL_SCOPED_ROLES.includes(targetRole) ? stall_id : null,
    });

    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        user: {
          id: user._id,
          email: user.email,
          full_name: user.full_name,
          role: user.role,
          stall_id: user.stall_id,
          is_2fa_enabled: user.is_2fa_enabled,
        },
      },
    });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: err.message,
      });
    }
    console.error('[auth-rbac] Register error:', err);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during registration',
    });
  }
};

// POST /api/v1/auth/login
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password_hash +totp_secret_enc');
    if (!user || !user.is_active) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    if (TWO_FA_REQUIRED_ROLES.includes(user.role) && user.is_2fa_enabled && user.totp_secret_enc) {
      const tempToken = jwt.sign(
        { userId: user._id.toString(), purpose: '2FA_PENDING' },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: '5m' }
      );
      return res.status(200).json({
        success: true,
        message: '2FA verification required',
        data: {
          requires_2fa: true,
          temp_token: tempToken,
        },
      });
    }

    return completeLoginSession(req, res, user);
  } catch (err) {
    console.error('[auth-rbac] Login error:', err);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during login',
    });
  }
};

// POST /api/v1/auth/2fa/setup (Authenticated UR-05 / UR-07)
const setup2fa = async (req, res) => {
  try {
    if (!TWO_FA_REQUIRED_ROLES.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'TOTP 2FA setup is restricted to UR-05 and UR-07 roles',
      });
    }

    const user = await User.findById(req.user.userId).select('+totp_secret_enc');
    if (!user || !user.is_active) {
      return res.status(404).json({
        success: false,
        message: 'Active user not found',
      });
    }

    const { base32Secret } = generateTotpSecret();
    user.totp_secret_enc = encryptSecret(base32Secret);
    await user.save();

    const otpauthUrl = buildOtpAuthUri(user.email, base32Secret);

    return res.status(200).json({
      success: true,
      message: '2FA secret generated. Verify a 6-digit code via /2fa/verify to enable.',
      data: {
        secret: base32Secret,
        otpauth_url: otpauthUrl,
      },
    });
  } catch (err) {
    console.error('[auth-rbac] 2FA setup error:', err);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during 2FA setup',
    });
  }
};

// POST /api/v1/auth/2fa/verify (Supports either temp_token login completion or authenticated activation)
const verify2fa = async (req, res) => {
  try {
    const { code, temp_token } = req.body;

    if (!code || !/^\d{6}$/.test(String(code).trim())) {
      return res.status(400).json({
        success: false,
        message: 'A valid 6-digit TOTP code is required',
      });
    }

    if (temp_token) {
      let decoded;
      try {
        decoded = jwt.verify(temp_token, process.env.JWT_ACCESS_SECRET);
      } catch (_) {
        return res.status(401).json({
          success: false,
          message: 'Invalid or expired 2FA temporary token',
        });
      }

      if (decoded.purpose !== '2FA_PENDING' || !decoded.userId) {
        return res.status(401).json({
          success: false,
          message: 'Invalid 2FA token purpose',
        });
      }

      const user = await User.findById(decoded.userId).select('+totp_secret_enc');
      if (!user || !user.is_active || !user.totp_secret_enc) {
        return res.status(401).json({
          success: false,
          message: '2FA is not configured for this account',
        });
      }

      const secretBase32 = decryptSecret(user.totp_secret_enc);
      if (!verifyTotpCode(secretBase32, code)) {
        return res.status(401).json({
          success: false,
          message: 'Invalid 2FA code',
        });
      }

      return completeLoginSession(req, res, user);
    }

    if (!req.user || !req.user.userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication or temp_token is required for 2FA verification',
      });
    }

    const user = await User.findById(req.user.userId).select('+totp_secret_enc');
    if (!user || !user.is_active || !user.totp_secret_enc) {
      return res.status(400).json({
        success: false,
        message: 'Run /2fa/setup first before verifying',
      });
    }

    const secretBase32 = decryptSecret(user.totp_secret_enc);
    if (!verifyTotpCode(secretBase32, code)) {
      return res.status(401).json({
        success: false,
        message: 'Invalid 2FA code',
      });
    }

    user.is_2fa_enabled = true;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Two-factor authentication enabled successfully',
      data: {
        is_2fa_enabled: true,
      },
    });
  } catch (err) {
    console.error('[auth-rbac] 2FA verify error:', err);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during 2FA verification',
    });
  }
};

// POST /api/v1/auth/refresh
const refresh = async (req, res) => {
  try {
    const { refresh_token } = req.body;
    if (!refresh_token || typeof refresh_token !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'refresh_token is required',
      });
    }

    const rotation = await rotateRefreshToken(refresh_token);
    if (rotation.error) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired refresh token',
        errors: [{ field: 'refresh_token', reason: rotation.error }],
      });
    }

    const user = await User.findById(rotation.userId);
    if (!user || !user.is_active) {
      return res.status(401).json({
        success: false,
        message: 'User account is inactive or not found',
      });
    }

    const { accessToken, refreshToken } = await issueTokenPair(user);

    return res.status(200).json({
      success: true,
      message: 'Token refreshed successfully',
      data: {
        access_token: accessToken,
        refresh_token: refreshToken,
      },
    });
  } catch (err) {
    console.error('[auth-rbac] Refresh error:', err);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during token refresh',
    });
  }
};

// POST /api/v1/auth/logout
const logout = async (req, res) => {
  try {
    const { refresh_token } = req.body;
    if (refresh_token && typeof refresh_token === 'string') {
      await revokeRefreshToken(refresh_token);
    }

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (err) {
    console.error('[auth-rbac] Logout error:', err);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during logout',
    });
  }
};

// GET /api/v1/auth/me
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user || !user.is_active) {
      return res.status(404).json({
        success: false,
        message: 'Active user not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'User profile retrieved',
      data: {
        user: {
          id: user._id,
          email: user.email,
          full_name: user.full_name,
          role: user.role,
          stall_id: user.stall_id,
          is_2fa_enabled: user.is_2fa_enabled,
          created_at: user.created_at,
        },
      },
    });
  } catch (err) {
    console.error('[auth-rbac] GetMe error:', err);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
};

module.exports = {
  register,
  login,
  setup2fa,
  verify2fa,
  refresh,
  logout,
  getMe,
};
