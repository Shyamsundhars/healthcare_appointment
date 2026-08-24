const prisma = require('../config/db');
const logger = require('../utils/logger');
const notificationService = require('../services/notificationService');

// Reminds patients ~24h (within a rolling window matched to the cron
// interval) before a CONFIRMED appointment. Idempotent: it checks
// NotificationLog for an existing APPOINTMENT_REMINDER row for that
// appointment before sending, so re-running the job never double-sends.
async function run() {
  try {
    const now = new Date();
    const windowStart = new Date(now.getTime() + 23 * 60 * 60_000);
    const windowEnd = new Date(now.getTime() + 25 * 60 * 60_000);

    const appointments = await prisma.appointment.findMany({
      where: { status: 'CONFIRMED', slotStart: { gte: windowStart, lte: windowEnd } },
      include: { patient: true, doctor: true },
    });

    let sent = 0;
    for (const appt of appointments) {
      // eslint-disable-next-line no-await-in-loop
      const alreadyReminded = await prisma.notificationLog.count({
        where: { appointmentId: appt.id, type: 'APPOINTMENT_REMINDER' },
      });
      if (alreadyReminded > 0) continue;
      // eslint-disable-next-line no-await-in-loop
      await notificationService.notifyReminder(appt);
      sent += 1;
    }
    if (sent > 0) logger.info(`[appointmentReminder] Sent ${sent} reminder(s)`);
  } catch (err) {
    logger.error('[appointmentReminder] job failed:', err.message || err);
  }
}

module.exports = { run };
