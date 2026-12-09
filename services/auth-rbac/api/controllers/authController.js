const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const {
  issueTokenPair,
  rotateRefreshToken,
  revokeRefreshToken,
} = require('../services/tokenService');

const PRIVILEGED_PROVISIONERS = ['UR-06', 'UR-07'];
const STALL_SCOPED_ROLES = ['UR-03', 'UR-04'];
const TWO_FA_REQUIRED_ROLES = ['UR-05', 'UR-07'];

// Helper: Optional Bearer token parser for /register (Manager/Admin provisioning)
const extractOptionalActor = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(authHeader.slice(7).trim(), process.env.JWT_ACCESS_SECRET);
  } catch (_) {
    return null;
  }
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

    // Public self-registration allows ONLY UR-01 (Customer)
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

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password_hash');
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

    // Check mandatory 2FA for UR-05 & UR-07 when enabled
    if (TWO_FA_REQUIRED_ROLES.includes(user.role) && user.is_2fa_enabled) {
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

    const { accessToken, refreshToken } = await issueTokenPair(user);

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
        },
      },
    });
  } catch (err) {
    console.error('[auth-rbac] Login error:', err);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during login',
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
  refresh,
  logout,
  getMe,
};
