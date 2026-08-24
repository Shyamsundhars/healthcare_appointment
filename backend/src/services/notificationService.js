const emailService = require('./emailService');
const calendarService = require('./calendarService');
const logger = require('../utils/logger');

/**
 * All functions here are called AFTER the relevant DB transaction has
 * committed. They intentionally never throw: email/calendar failures are
 * logged and (for email) retried by the background job, but must never roll
 * back or block an already-successful booking/cancellation.
 */

async function safe(label, fn) {
  try {
    await fn();
  } catch (err) {
    logger.error(`[notificationService] ${label} failed:`, err.message || err);
  }
}

async function notifyBookingConfirmed(appointment) {
  const { patient, doctor, doctorProfile } = appointment;

  await safe('booking email to patient', async () => {
    const { subject, html } = emailService.templates.bookingConfirmation(patient.name, doctor.name, appointment.slotStart, 'PATIENT');
    await emailService.queueAndSend({ appointmentId: appointment.id, toEmail: patient.email, type: 'BOOKING_CONFIRMATION', subject, bodyHtml: html });
  });

  await safe('booking email to doctor', async () => {
    const { subject, html } = emailService.templates.bookingConfirmation(doctor.name, patient.name, appointment.slotStart, 'DOCTOR');
    await emailService.queueAndSend({ appointmentId: appointment.id, toEmail: doctor.email, type: 'BOOKING_CONFIRMATION', subject, bodyHtml: html });
  });

  await safe('calendar event for patient', () =>
    calendarService.createEventForUser({
      appointmentId: appointment.id,
      userId: patient.id,
      summary: `Appointment with Dr. ${doctor.name}${doctorProfile ? ` (${doctorProfile.specialization})` : ''}`,
      description: 'Booked via City Clinic Appointment Manager.',
      start: appointment.slotStart,
      end: appointment.slotEnd,
      attendeeEmail: doctor.email,
    })
  );

  await safe('calendar event for doctor', () =>
    calendarService.createEventForUser({
      appointmentId: appointment.id,
      userId: doctor.id,
      summary: `Appointment with ${patient.name}`,
      description: 'Booked via City Clinic Appointment Manager.',
      start: appointment.slotStart,
      end: appointment.slotEnd,
      attendeeEmail: patient.email,
    })
  );
}

async function notifyCancelled(appointment, { reason, isLeaveTriggered = false } = {}) {
  const { patient, doctor } = appointment;

  await safe('cancellation email to patient', async () => {
    const tpl = isLeaveTriggered
      ? emailService.templates.leaveCancellation(patient.name, doctor.name, appointment.slotStart, reason)
      : emailService.templates.cancellation(patient.name, doctor.name, appointment.slotStart, reason);
    await emailService.queueAndSend({
      appointmentId: appointment.id,
      toEmail: patient.email,
      type: isLeaveTriggered ? 'LEAVE_CANCELLATION' : 'CANCELLATION',
      subject: tpl.subject,
      bodyHtml: tpl.html,
    });
  });

  await safe('cancellation email to doctor', async () => {
    const { subject, html } = emailService.templates.cancellation(doctor.name, patient.name, appointment.slotStart, reason);
    await emailService.queueAndSend({ appointmentId: appointment.id, toEmail: doctor.email, type: 'CANCELLATION', subject, bodyHtml: html });
  });

  await safe('delete calendar event for patient', () => calendarService.deleteEventForUser({ appointmentId: appointment.id, userId: patient.id }));
  await safe('delete calendar event for doctor', () => calendarService.deleteEventForUser({ appointmentId: appointment.id, userId: doctor.id }));
}

async function notifyRescheduled(appointment, oldSlotStart) {
  const { patient, doctor } = appointment;

  await safe('reschedule email to patient', async () => {
    const { subject, html } = emailService.templates.reschedule(patient.name, doctor.name, oldSlotStart, appointment.slotStart);
    await emailService.queueAndSend({ appointmentId: appointment.id, toEmail: patient.email, type: 'RESCHEDULE', subject, bodyHtml: html });
  });
  await safe('reschedule email to doctor', async () => {
    const { subject, html } = emailService.templates.reschedule(doctor.name, patient.name, oldSlotStart, appointment.slotStart);
    await emailService.queueAndSend({ appointmentId: appointment.id, toEmail: doctor.email, type: 'RESCHEDULE', subject, bodyHtml: html });
  });

  await safe('update calendar event for patient', () =>
    calendarService.updateEventForUser({ appointmentId: appointment.id, userId: patient.id, start: appointment.slotStart, end: appointment.slotEnd })
  );
  await safe('update calendar event for doctor', () =>
    calendarService.updateEventForUser({ appointmentId: appointment.id, userId: doctor.id, start: appointment.slotStart, end: appointment.slotEnd })
  );
}

async function notifyPostVisitSummary(appointment, patientSummaryHtml) {
  await safe('post-visit summary email', async () => {
    const { subject, html } = emailService.templates.postVisitSummary(appointment.patient.name, appointment.doctor.name, patientSummaryHtml);
    await emailService.queueAndSend({ appointmentId: appointment.id, toEmail: appointment.patient.email, type: 'POST_VISIT_SUMMARY', subject, bodyHtml: html });
  });
}

async function notifyReminder(appointment) {
  await safe('appointment reminder to patient', async () => {
    const { subject, html } = emailService.templates.reminder(appointment.patient.name, appointment.doctor.name, appointment.slotStart);
    await emailService.queueAndSend({ appointmentId: appointment.id, toEmail: appointment.patient.email, type: 'APPOINTMENT_REMINDER', subject, bodyHtml: html });
  });
}

async function notifyMedicationReminder(reminder, patientEmail, patientName) {
  await safe('medication reminder email', async () => {
    const { subject, html } = emailService.templates.medicationReminder(patientName, reminder.medicineName, reminder.dosage);
    await emailService.queueAndSend({ appointmentId: reminder.appointmentId, toEmail: patientEmail, type: 'MEDICATION_REMINDER', subject, bodyHtml: html });
  });
}

module.exports = {
  notifyBookingConfirmed,
  notifyCancelled,
  notifyRescheduled,
  notifyPostVisitSummary,
  notifyReminder,
  notifyMedicationReminder,
};
