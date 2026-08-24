const emailService = require('../services/emailService');
const logger = require('../utils/logger');

async function run() {
  try {
    const count = await emailService.retryDueNotifications();
    if (count > 0) logger.info(`[emailRetry] Processed ${count} due notification(s)`);
  } catch (err) {
    logger.error('[emailRetry] job failed:', err.message || err);
  }
}

module.exports = { run };
