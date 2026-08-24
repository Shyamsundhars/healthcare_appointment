const prisma = require('../config/db');
const ApiError = require('../utils/apiError');
const appointmentService = require('./appointmentService');

/**
 * Marks a doctor unavailable for a date and cancels + notifies every patient
 * who already had a HELD or CONFIRMED slot that day. Leave creation itself
 * is a single DB write (fast, always succeeds if the date is free); the
 * per-appointment cancellation + notification fan-out happens afterward and
 * each cancellation is independently resilient (see appointmentService /
 * notificationService — a failed email never rolls back the cancellation).
 */
async function createLeave({ doctorProfileId, date, reason }) {
  const dateOnly = new Date(date);
  dateOnly.setUTCHours(0, 0, 0, 0);

  const existing = await prisma.doctorLeave.findUnique({
    where: { doctorId_date: { doctorId: doctorProfileId, date: dateOnly } },
  });
  if (existing) throw ApiError.conflict('Leave already recorded for this date');

  const leave = await prisma.doctorLeave.create({
    data: { doctorId: doctorProfileId, date: dateOnly, reason: reason || null },
  });

  const doctorProfile = await prisma.doctorProfile.findUnique({ where: { id: doctorProfileId } });
  const dayEnd = new Date(dateOnly);
  dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

  const affected = await prisma.appointment.findMany({
    where: {
      doctorId: doctorProfile.userId,
      status: { in: ['HELD', 'CONFIRMED'] },
      slotStart: { gte: dateOnly, lt: dayEnd },
    },
    select: { id: true },
  });

  const results = [];
  for (const appt of affected) {
    // eslint-disable-next-line no-await-in-loop
    const cancelled = await appointmentService.cancelAppointment({
      appointmentId: appt.id,
      reason: reason ? `Doctor on leave: ${reason}` : 'Doctor on leave',
      isLeaveTriggered: true,
    });
    results.push(cancelled.id);
  }

  return { leave, cancelledAppointmentIds: results };
}

async function removeLeave({ doctorProfileId, leaveId }) {
  const leave = await prisma.doctorLeave.findUnique({ where: { id: leaveId } });
  if (!leave || leave.doctorId !== doctorProfileId) throw ApiError.notFound('Leave record not found');
  await prisma.doctorLeave.delete({ where: { id: leaveId } });
  return { ok: true };
}

async function listLeaves(doctorProfileId) {
  return prisma.doctorLeave.findMany({ where: { doctorId: doctorProfileId }, orderBy: { date: 'asc' } });
}

module.exports = { createLeave, removeLeave, listLeaves };
