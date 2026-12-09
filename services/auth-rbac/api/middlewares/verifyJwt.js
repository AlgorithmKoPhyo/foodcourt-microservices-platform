const jwt = require('jsonwebtoken');

const verifyJwt = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Authorization header with Bearer token is required',
      errors: [{ field: 'authorization', reason: 'Missing or malformed Bearer token' }],
    });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access token is missing',
      errors: [{ field: 'token', reason: 'Empty token value' }],
    });
  }

  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    return res.status(500).json({
      success: false,
      message: 'JWT access secret is not configured',
    });
  }

  try {
    const decoded = jwt.verify(token, secret);
    req.user = {
      userId: decoded.userId,
      email: decoded.email,
      role: decoded.role,
      stallId: decoded.stallId || null,
    };
    return next();
  } catch (err) {
    const isExpired = err.name === 'TokenExpiredError';
    return res.status(401).json({
      success: false,
      message: isExpired ? 'Access token has expired' : 'Invalid access token',
      errors: [{ field: 'token', reason: isExpired ? 'TokenExpiredError' : 'JsonWebTokenError' }],
    });
  }
};

module.exports = verifyJwt;
