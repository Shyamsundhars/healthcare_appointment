const reminderService = require('../services/reminderService');
const logger = require('../utils/logger');

async function run() {
  try {
    await reminderService.sendDueMedicationReminders();
  } catch (err) {
    logger.error('[medicationReminder] job failed:', err.message || err);
  }
}

module.exports = { run };
