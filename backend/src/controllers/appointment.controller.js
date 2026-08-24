const prisma = require('../config/db');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const slotService = require('../services/slotService');
const appointmentService = require('../services/appointmentService');

// --- Doctor discovery (public) -----------------------------------------

const searchDoctors = asyncHandler(async (req, res) => {
  const { specialization, q } = req.query;
  const where = { isActive: true };
  if (specialization) where.specialization = { equals: specialization, mode: 'insensitive' };
  if (q) {
    where.OR = [
      { specialization: { contains: q, mode: 'insensitive' } },
      { user: { name: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const doctors = await prisma.doctorProfile.findMany({
    where,
    include: { user: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ doctors });
});

const listSpecializations = asyncHandler(async (req, res) => {
  const rows = await prisma.doctorProfile.findMany({
    where: { isActive: true },
    select: { specialization: true },
    distinct: ['specialization'],
  });
  res.json({ specializations: rows.map((r) => r.specialization) });
});

const getDoctorPublicProfile = asyncHandler(async (req, res) => {
  const doctor = await prisma.doctorProfile.findUnique({
    where: { id: req.params.doctorId },
    include: { user: { select: { id: true, name: true } } },
  });
  if (!doctor || !doctor.isActive) throw ApiError.notFound('Doctor not found');
  res.json({ doctor });
});

const getDoctorAvailability = asyncHandler(async (req, res) => {
  const days = Math.min(Number(req.query.days) || 14, 30);
  const from = req.query.from ? new Date(req.query.from) : new Date();
  const slots = await slotService.getAvailableSlots(req.params.doctorId, from, days);
  res.json({ slots });
});

// --- Booking flow (patient) --------------------------------------------

const holdSlot = asyncHandler(async (req, res) => {
  const appointment = await appointmentService.holdSlot({
    patientId: req.user.id,
    doctorId: req.body.doctorId,
    slotStart: req.body.slotStart,
  });
  res.status(201).json({ appointment });
});

const submitSymptoms = asyncHandler(async (req, res) => {
  const submission = await appointmentService.submitSymptoms({
    appointmentId: req.params.appointmentId,
    patientId: req.user.id,
    symptomsText: req.body.symptomsText,
  });
  res.status(201).json({ symptomSubmission: submission });
});

const confirmAppointment = asyncHandler(async (req, res) => {
  const appointment = await appointmentService.confirmAppointment({
    appointmentId: req.params.appointmentId,
    patientId: req.user.id,
  });
  res.json({ appointment });
});

const rescheduleAppointment = asyncHandler(async (req, res) => {
  const appointment = await appointmentService.rescheduleAppointment({
    appointmentId: req.params.appointmentId,
    patientId: req.user.id,
    newSlotStart: req.body.newSlotStart,
  });
  res.json({ appointment });
});

// Either the owning patient or the assigned doctor may cancel.
const cancelAppointment = asyncHandler(async (req, res) => {
  const existing = await prisma.appointment.findUnique({ where: { id: req.params.appointmentId } });
  if (!existing) throw ApiError.notFound('Appointment not found');
  const isOwnerPatient = req.user.role === 'PATIENT' && existing.patientId === req.user.id;
  const isOwnerDoctor = req.user.role === 'DOCTOR' && existing.doctorId === req.user.id;
  if (!isOwnerPatient && !isOwnerDoctor && req.user.role !== 'ADMIN') {
    throw ApiError.forbidden('You cannot cancel this appointment');
  }

  const appointment = await appointmentService.cancelAppointment({
    appointmentId: req.params.appointmentId,
    reason: req.body.reason,
  });
  res.json({ appointment });
});

// --- Patient's own appointments -----------------------------------------

const listMyAppointments = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const where = { patientId: req.user.id };
  if (status) where.status = status;

  const appointments = await prisma.appointment.findMany({
    where,
    include: {
      doctor: { select: { id: true, name: true, doctorProfile: { select: { id: true, specialization: true } } } },
      symptomSubmission: true,
      visitNote: true,
    },
    orderBy: { slotStart: 'desc' },
  });
  res.json({ appointments });
});

const getMyAppointmentDetail = asyncHandler(async (req, res) => {
  const appointment = await prisma.appointment.findUnique({
    where: { id: req.params.appointmentId },
    include: {
      doctor: { select: { id: true, name: true, doctorProfile: { select: { id: true, specialization: true } } } },
      symptomSubmission: true,
      visitNote: true,
    },
  });
  if (!appointment || appointment.patientId !== req.user.id) throw ApiError.notFound('Appointment not found');
  res.json({ appointment });
});

module.exports = {
  searchDoctors,
  listSpecializations,
  getDoctorPublicProfile,
  getDoctorAvailability,
  holdSlot,
  submitSymptoms,
  confirmAppointment,
  rescheduleAppointment,
  cancelAppointment,
  listMyAppointments,
  getMyAppointmentDetail,
};
