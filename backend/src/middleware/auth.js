const { verifyToken } = require('../utils/jwt');
const ApiError = require('../utils/apiError');
const prisma = require('../config/db');

/**
 * Verifies the Bearer JWT and attaches `req.user = { id, role, email, name }`.
 * Also re-checks the user still exists (handles deleted/deactivated accounts).
 */
function requireAuth() {
  return async (req, res, next) => {
    try {
      const header = req.headers.authorization || '';
      const [scheme, token] = header.split(' ');
      if (scheme !== 'Bearer' || !token) {
        throw ApiError.unauthorized('Missing or malformed Authorization header');
      }

      let payload;
      try {
        payload = verifyToken(token);
      } catch (err) {
        throw ApiError.unauthorized('Invalid or expired token');
      }

      const user = await prisma.user.findUnique({ where: { id: payload.sub } });
      if (!user) throw ApiError.unauthorized('User no longer exists');

      req.user = { id: user.id, role: user.role, email: user.email, name: user.name };
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Restricts a route to one or more roles. Use after requireAuth().
 *   router.get('/admin-only', requireAuth(), requireRole('ADMIN'), handler)
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden(`Requires role: ${roles.join(' or ')}`));
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
