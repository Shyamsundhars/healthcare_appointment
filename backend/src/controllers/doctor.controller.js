const prisma = require('../config/db');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const llmService = require('../services/llmService');
const reminderService = require('../services/reminderService');
const notificationService = require('../services/notificationService');

const getMyProfile = asyncHandler(async (req, res) => {
  const profile = await prisma.doctorProfile.findUnique({
    where: { userId: req.user.id },
    include: { workingHours: true, leaves: { orderBy: { date: 'asc' } } },
  });
  if (!profile) throw ApiError.notFound('Doctor profile not found');
  res.json({ profile });
});

// Doctor's appointment queue, most relevant (soonest confirmed) first, each
// including the AI-generated pre-visit summary so the doctor can triage
// before the visit even starts.
const listMyAppointments = asyncHandler(async (req, res) => {
  const { status, from, to } = req.query;
  const where = { doctorId: req.user.id };
  if (status) where.status = status;
  if (from || to) {
    where.slotStart = {};
    if (from) where.slotStart.gte = new Date(from);
    if (to) where.slotStart.lte = new Date(to);
  }

  const appointments = await prisma.appointment.findMany({
    where,
    include: {
      patient: { select: { id: true, name: true, email: true, phone: true } },
      symptomSubmission: true,
      visitNote: true,
    },
    orderBy: { slotStart: 'asc' },
  });
  res.json({ appointments });
});

const getAppointmentDetail = asyncHandler(async (req, res) => {
  const appointment = await prisma.appointment.findUnique({
    where: { id: req.params.appointmentId },
    include: {
      patient: { select: { id: true, name: true, email: true, phone: true } },
      symptomSubmission: true,
      visitNote: true,
    },
  });
  if (!appointment || appointment.doctorId !== req.user.id) throw ApiError.notFound('Appointment not found');
  res.json({ appointment });
});

// Doctor submits raw clinical notes + structured prescription. The LLM turns
// this into a patient-friendly summary; medication reminders are scheduled;
// the appointment is marked COMPLETED; the patient is emailed the summary.
const submitVisitNote = asyncHandler(async (req, res) => {
  const { doctorNotes, prescription } = req.body;
  const appointment = await prisma.appointment.findUnique({
    where: { id: req.params.appointmentId },
    include: { patient: true, doctor: true },
  });
  if (!appointment || appointment.doctorId !== req.user.id) throw ApiError.notFound('Appointment not found');
  if (appointment.status !== 'CONFIRMED') {
    throw ApiError.badRequest(`Cannot add a visit note to an appointment with status ${appointment.status}`);
  }

  const summary = await llmService.generatePostVisitSummary(doctorNotes, prescription);

  const visitNote = await prisma.visitNote.create({
    data: {
      appointmentId: appointment.id,
      doctorNotes,
      prescriptionStructured: prescription,
      patientSummary: summary.patientSummary,
      followUpSteps: summary.followUpSteps,
      rawLlmResponse: summary.rawLlmResponse,
      llmStatus: summary.llmStatus,
    },
  });

  await prisma.appointment.update({ where: { id: appointment.id }, data: { status: 'COMPLETED' } });
  await reminderService.createRemindersForVisit(appointment.id, appointment.patientId, prescription);

  const summaryHtml = `<p>${summary.patientSummary.replace(/\n/g, '</p><p>')}</p>${
    summary.followUpSteps ? `<p><strong>Follow-up:</strong> ${summary.followUpSteps}</p>` : ''
  }`;
  await notificationService.notifyPostVisitSummary(appointment, summaryHtml);

  res.status(201).json({ visitNote });
});

module.exports = { getMyProfile, listMyAppointments, getAppointmentDetail, submitVisitNote };
