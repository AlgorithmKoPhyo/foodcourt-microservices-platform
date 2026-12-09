const STALL_SCOPED_ROLES = ['UR-03', 'UR-04'];

const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required before role check',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: insufficient role permissions',
        errors: [{ field: 'role', reason: `Role ${req.user.role} is not allowed` }],
      });
    }

    if (STALL_SCOPED_ROLES.includes(req.user.role) && !req.user.stallId) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: stall scope is missing for this role',
        errors: [{ field: 'stallId', reason: 'stallId is required for UR-03 and UR-04' }],
      });
    }

    return next();
  };
};

module.exports = requireRole;
