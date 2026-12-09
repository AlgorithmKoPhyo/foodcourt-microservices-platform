const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const RefreshToken = require('../models/RefreshToken');

const ACCESS_TTL = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
const REFRESH_TTL_DAYS = parseInt(process.env.JWT_REFRESH_EXPIRES_DAYS || '7', 10);

const hashToken = (rawToken) => {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
};

const signAccessToken = (user) => {
  const payload = {
    userId: user._id.toString(),
    email: user.email,
    role: user.role,
    stallId: user.stall_id ? user.stall_id.toString() : null,
  };

  return jwt.sign(payload, process.env.JWT_ACCESS_SECRET, {
    expiresIn: ACCESS_TTL,
  });
};

const issueTokenPair = async (user) => {
  const accessToken = signAccessToken(user);
  const rawRefreshToken = crypto.randomBytes(40).toString('hex');
  const tokenHash = hashToken(rawRefreshToken);

  const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

  await RefreshToken.create({
    token_hash: tokenHash,
    user_id: user._id,
    expires_at: expiresAt,
    revoked: false,
  });

  return { accessToken, refreshToken: rawRefreshToken };
};

const rotateRefreshToken = async (rawRefreshToken) => {
  const tokenHash = hashToken(rawRefreshToken);
  const existing = await RefreshToken.findOne({ token_hash: tokenHash });

  if (!existing) {
    return { error: 'INVALID_TOKEN' };
  }

  // Reuse detection: အသုံးပြုပြီးသား token ပြန်သုံးလာရင် user ရဲ့ active tokens အားလုံး revoke လုပ်မယ်
  if (existing.revoked) {
    await RefreshToken.updateMany({ user_id: existing.user_id }, { $set: { revoked: true } });
    return { error: 'TOKEN_REUSE_DETECTED' };
  }

  if (existing.expires_at <= new Date()) {
    existing.revoked = true;
    await existing.save();
    return { error: 'TOKEN_EXPIRED' };
  }

  existing.revoked = true;
  await existing.save();

  return { userId: existing.user_id };
};

const revokeRefreshToken = async (rawRefreshToken) => {
  const tokenHash = hashToken(rawRefreshToken);
  await RefreshToken.updateOne({ token_hash: tokenHash }, { $set: { revoked: true } });
};

module.exports = {
  signAccessToken,
  issueTokenPair,
  rotateRefreshToken,
  revokeRefreshToken,
};
