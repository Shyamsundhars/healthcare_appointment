const cron = require('node-cron');
const env = require('../config/env');
const logger = require('../utils/logger');

const slotHoldCleanup = require('./slotHoldCleanup.job');
const emailRetry = require('./emailRetry.job');
const medicationReminder = require('./medicationReminder.job');
const appointmentReminder = require('./appointmentReminder.job');

/**
 * Registers all recurring jobs. This runs inside the same Node process as
 * the API — fine for a single-instance deployment on Render/Railway/Fly
 * (all support long-running processes). If you deploy the API as serverless
 * functions (e.g. Vercel), swap these for Vercel Cron Jobs / a hosted queue
 * instead, since cron.schedule() won't persist between invocations there.
 */
function startScheduler() {
  cron.schedule(env.JOB_SLOT_CLEANUP_CRON, slotHoldCleanup.run);
  cron.schedule(env.JOB_EMAIL_RETRY_CRON, emailRetry.run);
  cron.schedule(env.JOB_MEDICATION_REMINDER_CRON, medicationReminder.run);
  cron.schedule(env.JOB_APPOINTMENT_REMINDER_CRON, appointmentReminder.run);

  logger.info('[scheduler] Background jobs registered:', {
    slotCleanup: env.JOB_SLOT_CLEANUP_CRON,
    emailRetry: env.JOB_EMAIL_RETRY_CRON,
    medicationReminder: env.JOB_MEDICATION_REMINDER_CRON,
    appointmentReminder: env.JOB_APPOINTMENT_REMINDER_CRON,
  });
}

module.exports = { startScheduler };
