const prisma = require('../config/db');

function addMinutes(date, mins) {
  return new Date(date.getTime() + mins * 60_000);
}

function toDateOnlyString(date) {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD
}

/**
 * Builds the list of slot start times for a single calendar date based on the
 * doctor's recurring working-hours blocks for that weekday. Does NOT yet
 * filter out already-booked slots — see getAvailableSlots for that.
 */
function generateRawSlotsForDate(workingHours, slotDurationMins, dateOnly) {
  const dayOfWeek = new Date(`${dateOnly}T00:00:00Z`).getUTCDay();
  const blocksForDay = workingHours.filter((wh) => wh.dayOfWeek === dayOfWeek);
  const slots = [];

  for (const block of blocksForDay) {
    const [startH, startM] = block.startTime.split(':').map(Number);
    const [endH, endM] = block.endTime.split(':').map(Number);
    let cursor = new Date(`${dateOnly}T00:00:00Z`);
    cursor.setUTCHours(startH, startM, 0, 0);
    const blockEnd = new Date(`${dateOnly}T00:00:00Z`);
    blockEnd.setUTCHours(endH, endM, 0, 0);

    while (addMinutes(cursor, slotDurationMins) <= blockEnd) {
      slots.push(new Date(cursor));
      cursor = addMinutes(cursor, slotDurationMins);
    }
  }
  return slots;
}

/**
 * Returns available slots for a doctor across [fromDate, fromDate + days).
 * A slot is excluded if: it's in the past, the doctor is on leave that date,
 * or a SlotLock already exists for that exact (doctorId, slotStart) — which
 * covers both HELD and CONFIRMED appointments since both hold a SlotLock row.
 */
async function getAvailableSlots(doctorId, fromDate, days = 14) {
  const doctor = await prisma.doctorProfile.findUnique({
    where: { id: doctorId },
    include: { workingHours: true },
  });
  if (!doctor || !doctor.isActive) return [];

  const rangeStart = new Date(fromDate);
  rangeStart.setUTCHours(0, 0, 0, 0);
  const rangeEnd = addMinutes(rangeStart, days * 24 * 60);

  const [leaves, locks] = await Promise.all([
    prisma.doctorLeave.findMany({
      where: { doctorId, date: { gte: rangeStart, lt: rangeEnd } },
    }),
    prisma.slotLock.findMany({
      where: { doctorId, slotStart: { gte: rangeStart, lt: rangeEnd } },
      select: { slotStart: true },
    }),
  ]);

  const leaveDates = new Set(leaves.map((l) => toDateOnlyString(l.date)));
  const lockedTimes = new Set(locks.map((l) => l.slotStart.toISOString()));

  const now = new Date();
  const result = [];

  for (let i = 0; i < days; i += 1) {
    const day = addMinutes(rangeStart, i * 24 * 60);
    const dateOnly = toDateOnlyString(day);
    if (leaveDates.has(dateOnly)) continue; // whole day blocked

    const raw = generateRawSlotsForDate(doctor.workingHours, doctor.slotDurationMins, dateOnly);
    for (const slotStart of raw) {
      if (slotStart <= now) continue; // no booking in the past
      if (lockedTimes.has(slotStart.toISOString())) continue; // already held/booked
      result.push({
        slotStart: slotStart.toISOString(),
        slotEnd: addMinutes(slotStart, doctor.slotDurationMins).toISOString(),
      });
    }
  }
  return result;
}

/** Validates that a requested slotStart is actually a legitimate slot for this doctor (not just any timestamp the client sends). */
async function isValidSlot(doctorId, slotStart) {
  const doctor = await prisma.doctorProfile.findUnique({ where: { id: doctorId }, include: { workingHours: true } });
  if (!doctor || !doctor.isActive) return { valid: false, reason: 'Doctor not found or inactive' };

  const start = new Date(slotStart);
  if (Number.isNaN(start.getTime()) || start <= new Date()) {
    return { valid: false, reason: 'Slot must be a valid future date/time' };
  }

  const dateOnly = toDateOnlyString(start);
  const onLeave = await prisma.doctorLeave.findUnique({ where: { doctorId_date: { doctorId, date: new Date(`${dateOnly}T00:00:00.000Z`) } } });
  if (onLeave) return { valid: false, reason: 'Doctor is on leave that day' };

  const raw = generateRawSlotsForDate(doctor.workingHours, doctor.slotDurationMins, dateOnly);
  const matches = raw.some((s) => s.getTime() === start.getTime());
  if (!matches) return { valid: false, reason: 'Not a valid slot start time for this doctor' };

  return { valid: true, slotEnd: addMinutes(start, doctor.slotDurationMins) };
}

module.exports = { getAvailableSlots, isValidSlot, generateRawSlotsForDate };
