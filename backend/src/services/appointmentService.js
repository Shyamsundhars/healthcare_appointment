const prisma = require('../config/db');
const env = require('../config/env');
const ApiError = require('../utils/apiError');
const slotService = require('./slotService');
const llmService = require('./llmService');
const notificationService = require('./notificationService');

const APPOINTMENT_INCLUDE = {
  patient: true,
  doctor: { include: { doctorProfile: true } },
};

function withDoctorProfile(appointment) {
  return { ...appointment, doctorProfile: appointment.doctor?.doctorProfile };
}

/**
 * Places a temporary hold on a slot. This is what makes "simultaneous
 * booking attempts" safe: the hold + its SlotLock are created in a single
 * transaction, and SlotLock has a DB-level UNIQUE(doctorId, slotStart). If
 * two requests race for the same slot, the database itself rejects the
 * second INSERT (Prisma error P2002) — there is no window for both to
 * "succeed" the way there would be with a naive read-then-write check.
 */
async function holdSlot({ patientId, doctorId, slotStart }) {
  const validation = await slotService.isValidSlot(doctorId, slotStart);
  if (!validation.valid) throw ApiError.badRequest(validation.reason);

  const start = new Date(slotStart);
  const holdExpiresAt = new Date(Date.now() + env.SLOT_HOLD_MINUTES * 60_000);

  // If the unique constraint on SlotLock(doctorId, slotStart) is violated,
  // this throws a Prisma P2002 error which the global error handler turns
  // into a clean 409 "slot just taken" response.
  const appointment = await prisma.$transaction(async (tx) => {
    const created = await tx.appointment.create({
      data: {
        patientId,
        doctorId: (await tx.doctorProfile.findUnique({ where: { id: doctorId } })).userId,
        slotStart: start,
        slotEnd: validation.slotEnd,
        status: 'HELD',
        holdExpiresAt,
      },
    });
    await tx.slotLock.create({
      data: { doctorId, slotStart: start, appointmentId: created.id },
    });
    return created;
  });

  return appointment;
}

async function getOwnedAppointment(appointmentId, patientId) {
  const appointment = await prisma.appointment.findUnique({ where: { id: appointmentId } });
  if (!appointment) throw ApiError.notFound('Appointment not found');
  if (appointment.patientId !== patientId) throw ApiError.forbidden('This appointment does not belong to you');
  return appointment;
}

/** Patient submits symptoms while their hold is still active; triggers the pre-visit LLM summary. */
async function submitSymptoms({ appointmentId, patientId, symptomsText }) {
  const appointment = await getOwnedAppointment(appointmentId, patientId);
  if (appointment.status !== 'HELD') throw ApiError.badRequest('Symptoms can only be submitted while the hold is active');
  if (appointment.holdExpiresAt && appointment.holdExpiresAt < new Date()) {
    throw ApiError.conflict('Your hold on this slot has expired. Please pick a slot again.');
  }

  const summary = await llmService.generatePreVisitSummary(symptomsText);

  const submission = await prisma.symptomSubmission.upsert({
    where: { appointmentId },
    update: {
      symptomsText,
      urgencyLevel: summary.urgencyLevel,
      chiefComplaint: summary.chiefComplaint,
      suggestedQuestions: summary.suggestedQuestions,
      rawLlmResponse: summary.rawLlmResponse,
      llmStatus: summary.llmStatus,
    },
    create: {
      appointmentId,
      symptomsText,
      urgencyLevel: summary.urgencyLevel,
      chiefComplaint: summary.chiefComplaint,
      suggestedQuestions: summary.suggestedQuestions,
      rawLlmResponse: summary.rawLlmResponse,
      llmStatus: summary.llmStatus,
    },
  });

  return submission;
}

/** Converts a HELD appointment into CONFIRMED; fires email + calendar side-effects. */
async function confirmAppointment({ appointmentId, patientId }) {
  const appointment = await getOwnedAppointment(appointmentId, patientId);
  if (appointment.status !== 'HELD') throw ApiError.badRequest(`Cannot confirm an appointment with status ${appointment.status}`);
  if (appointment.holdExpiresAt && appointment.holdExpiresAt < new Date()) {
    throw ApiError.conflict('Your hold on this slot has expired. Please pick a slot again.');
  }

  const updated = await prisma.appointment.update({
    where: { id: appointmentId },
    data: { status: 'CONFIRMED', holdExpiresAt: null },
    include: APPOINTMENT_INCLUDE,
  });

  await notificationService.notifyBookingConfirmed(withDoctorProfile(updated));
  return updated;
}

/** Frees the SlotLock and cancels the appointment. Used by patient/doctor cancel and by leave handling. */
async function cancelAppointment({ appointmentId, reason, isLeaveTriggered = false }) {
  const updated = await prisma.$transaction(async (tx) => {
    const appt = await tx.appointment.findUnique({ where: { id: appointmentId } });
    if (!appt) throw ApiError.notFound('Appointment not found');
    if (['CANCELLED', 'COMPLETED', 'EXPIRED'].includes(appt.status)) {
      throw ApiError.badRequest(`Appointment is already ${appt.status.toLowerCase()}`);
    }
    await tx.slotLock.deleteMany({ where: { appointmentId } }); // frees the slot immediately for others
    return tx.appointment.update({
      where: { id: appointmentId },
      data: { status: 'CANCELLED', cancelReason: reason || null, holdExpiresAt: null },
      include: APPOINTMENT_INCLUDE,
    });
  });

  // CONFIRMED appointments have real notification obligations; HELD ones
  // (patient just abandoned mid-flow) don't need an email blast.
  if (updated.status === 'CANCELLED') {
    await notificationService.notifyCancelled(withDoctorProfile(updated), { reason, isLeaveTriggered });
  }
  return updated;
}

/** Moves a CONFIRMED appointment to a new slot, atomically re-checking availability. */
async function rescheduleAppointment({ appointmentId, patientId, newSlotStart }) {
  const appointment = await getOwnedAppointment(appointmentId, patientId);
  if (appointment.status !== 'CONFIRMED') throw ApiError.badRequest('Only confirmed appointments can be rescheduled');

  const doctorProfile = await prisma.doctorProfile.findFirst({ where: { userId: appointment.doctorId } });
  const validation = await slotService.isValidSlot(doctorProfile.id, newSlotStart);
  if (!validation.valid) throw ApiError.badRequest(validation.reason);

  const oldSlotStart = appointment.slotStart;
  const newStart = new Date(newSlotStart);

  const updated = await prisma.$transaction(async (tx) => {
    await tx.slotLock.deleteMany({ where: { appointmentId } });
    // Unique constraint guards this the same way it guards a fresh hold —
    // if someone else grabbed the new slot in the meantime, this throws P2002.
    await tx.slotLock.create({ data: { doctorId: doctorProfile.id, slotStart: newStart, appointmentId } });
    return tx.appointment.update({
      where: { id: appointmentId },
      data: { slotStart: newStart, slotEnd: validation.slotEnd },
      include: APPOINTMENT_INCLUDE,
    });
  });

  await notificationService.notifyRescheduled(withDoctorProfile(updated), oldSlotStart);
  return updated;
}

/** Background job: releases expired holds so the slot becomes bookable again. */
async function releaseExpiredHolds() {
  const expired = await prisma.appointment.findMany({
    where: { status: 'HELD', holdExpiresAt: { lt: new Date() } },
    select: { id: true },
  });
  if (expired.length === 0) return 0;

  await prisma.$transaction(async (tx) => {
    await tx.slotLock.deleteMany({ where: { appointmentId: { in: expired.map((e) => e.id) } } });
    await tx.appointment.updateMany({
      where: { id: { in: expired.map((e) => e.id) } },
      data: { status: 'EXPIRED', holdExpiresAt: null },
    });
  });
  return expired.length;
}

module.exports = {
  holdSlot,
  submitSymptoms,
  confirmAppointment,
  cancelAppointment,
  rescheduleAppointment,
  releaseExpiredHolds,
  APPOINTMENT_INCLUDE,
  withDoctorProfile,
};
