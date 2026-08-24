const prisma = require('../config/db');
const logger = require('../utils/logger');
const notificationService = require('./notificationService');

/**
 * Turns a free-text frequency (as typed by the doctor, e.g. "Twice daily",
 * "Once at night", "Every 8 hours") into a set of daily clock times.
 * This is a best-effort heuristic — it always returns at least one time so a
 * reminder schedule is never silently dropped.
 */
function parseFrequencyToTimes(frequencyLabel) {
  const f = frequencyLabel.toLowerCase();

  if (/once\s*(a\s*day|daily)?/.test(f) && /night|bedtime|evening/.test(f)) return ['21:00'];
  if (/once\s*(a\s*day|daily)?/.test(f) && /morning/.test(f)) return ['08:00'];
  if (/(three|3)\s*times/.test(f)) return ['08:00', '14:00', '20:00'];
  if (/(four|4)\s*times/.test(f)) return ['07:00', '12:00', '17:00', '22:00'];
  if (/twice|two\s*times/.test(f)) return ['09:00', '21:00'];
  if (/every\s*6\s*hours?/.test(f)) return ['06:00', '12:00', '18:00', '00:00'];
  if (/every\s*8\s*hours?/.test(f)) return ['08:00', '16:00', '00:00'];
  if (/every\s*12\s*hours?/.test(f)) return ['09:00', '21:00'];
  if (/once/.test(f)) return ['09:00'];

  return ['09:00']; // safe default
}

/** Creates MedicationReminder rows for every prescription item on a visit note. */
async function createRemindersForVisit(appointmentId, patientId, prescription) {
  if (!prescription || prescription.length === 0) return [];
  const startDate = new Date();
  startDate.setUTCHours(0, 0, 0, 0);

  const rows = prescription.map((item) => {
    const endDate = new Date(startDate);
    endDate.setUTCDate(endDate.getUTCDate() + item.durationDays - 1);
    return {
      appointmentId,
      patientId,
      medicineName: item.medicine,
      dosage: item.dosage,
      frequencyLabel: item.frequency,
      scheduledTimes: parseFrequencyToTimes(item.frequency),
      startDate,
      endDate,
      active: true,
    };
  });

  await prisma.medicationReminder.createMany({ data: rows });
  return rows;
}

/**
 * Called by the medicationReminder cron job (every few minutes). Finds
 * reminders whose window includes "now" and haven't been sent for the
 * current (date, HH:mm slot) pair yet, and sends them.
 */
async function sendDueMedicationReminders(windowMinutes = 5) {
  const now = new Date();
  const todayDateOnly = new Date(now);
  todayDateOnly.setUTCHours(0, 0, 0, 0);
  const currentHHmm = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;

  const candidates = await prisma.medicationReminder.findMany({
    where: {
      active: true,
      startDate: { lte: todayDateOnly },
      endDate: { gte: todayDateOnly },
    },
    include: { appointment: { include: { patient: true } } },
  });

  let sent = 0;
  for (const reminder of candidates) {
    const times = Array.isArray(reminder.scheduledTimes) ? reminder.scheduledTimes : [];
    const due = times.find((t) => withinWindow(t, currentHHmm, windowMinutes));
    if (!due) continue;

    const alreadySentToday =
      reminder.lastSentDate &&
      new Date(reminder.lastSentDate).toDateString() === now.toDateString() &&
      reminder.lastSentSlot === due;
    if (alreadySentToday) continue;

    const patient = reminder.appointment?.patient;
    if (!patient) continue;

    // eslint-disable-next-line no-await-in-loop
    await notificationService.notifyMedicationReminder(reminder, patient.email, patient.name);
    // eslint-disable-next-line no-await-in-loop
    await prisma.medicationReminder.update({
      where: { id: reminder.id },
      data: { lastSentDate: todayDateOnly, lastSentSlot: due },
    });
    sent += 1;
  }

  if (sent > 0) logger.info(`[reminderService] Sent ${sent} medication reminder(s)`);
  return sent;
}

function withinWindow(hhmm, currentHHmm, windowMinutes) {
  const [h, m] = hhmm.split(':').map(Number);
  const [ch, cm] = currentHHmm.split(':').map(Number);
  const target = h * 60 + m;
  const current = ch * 60 + cm;
  return Math.abs(current - target) <= windowMinutes;
}

module.exports = { parseFrequencyToTimes, createRemindersForVisit, sendDueMedicationReminders };
