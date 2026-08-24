const router = require('express').Router();
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const {
  holdSlotSchema,
  submitSymptomsSchema,
  cancelAppointmentSchema,
  rescheduleAppointmentSchema,
} = require('../validators/appointment.validators');
const ctrl = require('../controllers/appointment.controller');

// --- Public doctor discovery ---
router.get('/doctors', ctrl.searchDoctors);
router.get('/doctors/specializations', ctrl.listSpecializations);
router.get('/doctors/:doctorId', ctrl.getDoctorPublicProfile);
router.get('/doctors/:doctorId/availability', ctrl.getDoctorAvailability);

// --- Patient booking flow ---
router.post('/appointments/hold', requireAuth(), requireRole('PATIENT'), validate(holdSlotSchema), ctrl.holdSlot);
router.post(
  '/appointments/:appointmentId/symptoms',
  requireAuth(),
  requireRole('PATIENT'),
  validate(submitSymptomsSchema),
  ctrl.submitSymptoms
);
router.post('/appointments/:appointmentId/confirm', requireAuth(), requireRole('PATIENT'), ctrl.confirmAppointment);
router.post(
  '/appointments/:appointmentId/reschedule',
  requireAuth(),
  requireRole('PATIENT'),
  validate(rescheduleAppointmentSchema),
  ctrl.rescheduleAppointment
);
router.post(
  '/appointments/:appointmentId/cancel',
  requireAuth(),
  requireRole('PATIENT', 'DOCTOR', 'ADMIN'),
  validate(cancelAppointmentSchema),
  ctrl.cancelAppointment
);

router.get('/appointments/mine', requireAuth(), requireRole('PATIENT'), ctrl.listMyAppointments);
router.get('/appointments/:appointmentId', requireAuth(), requireRole('PATIENT'), ctrl.getMyAppointmentDetail);

module.exports = router;
