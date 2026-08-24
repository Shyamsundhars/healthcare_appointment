const { Prisma } = require('@prisma/client');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

function notFoundHandler(req, res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

// Centralized so every controller can just `throw` or call `next(err)` and
// trust the response shape is consistent: { error: { message, details? } }
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Prisma unique constraint violation -> surfaces as 409 Conflict.
  // This is what actually backs the double-booking guard: two concurrent
  // requests both try to INSERT the same (doctorId, slotStart) SlotLock row;
  // only one wins at the DB level, the other lands here.
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return res.status(409).json({
      error: {
        message: 'That slot was just taken by another booking. Please pick a different time.',
        code: 'SLOT_CONFLICT',
      },
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
    return res.status(404).json({ error: { message: 'Requested record not found.' } });
  }

  if (err instanceof ApiError) {
    if (err.statusCode >= 500) logger.error(err.message, err.details, err.stack);
    return res.status(err.statusCode).json({ error: { message: err.message, details: err.details } });
  }

  logger.error('Unhandled error:', err);
  return res.status(500).json({ error: { message: 'Internal server error' } });
}

module.exports = { notFoundHandler, errorHandler };
