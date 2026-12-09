const STALL_SCOPED_ROLES = ['UR-03', 'UR-04'];

const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: insufficient role permissions',
      });
    }

    if (STALL_SCOPED_ROLES.includes(req.user.role) && !req.user.stallId) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: stall scope is missing for this role',
      });
    }

    return next();
  };
};

// Multi-Tenant Guard: UR-03 / UR-04 can ONLY access/modify their own stallId
const enforceStallOwnership = (req, res, next) => {
  const targetStallId = req.params.stallId || req.body.stall_id;
  if (['UR-06', 'UR-07'].includes(req.user.role)) {
    return next();
  }

  if (!targetStallId || String(req.user.stallId) !== String(targetStallId)) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: cross-stall access is denied',
    });
  }

  return next();
};

module.exports = {
  requireRole,
  enforceStallOwnership,
};
