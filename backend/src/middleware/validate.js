const ApiError = require('../utils/apiError');

/**
 * Validates req.body (default) against a Zod schema.
 * Usage: router.post('/x', validate(schema), handler)
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      return next(ApiError.badRequest('Validation failed', result.error.flatten()));
    }
    req[source] = result.data;
    next();
  };
}

module.exports = validate;
