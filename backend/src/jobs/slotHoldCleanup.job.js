const appointmentService = require('../services/appointmentService');
const logger = require('../utils/logger');

async function run() {
  try {
    const count = await appointmentService.releaseExpiredHolds();
    if (count > 0) logger.info(`[slotHoldCleanup] Released ${count} expired hold(s)`);
  } catch (err) {
    logger.error('[slotHoldCleanup] job failed:', err.message || err);
  }
}

module.exports = { run };
