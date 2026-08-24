const router = require('express').Router();
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { visitNoteSchema } = require('../validators/appointment.validators');
const ctrl = require('../controllers/doctor.controller');

router.use(requireAuth(), requireRole('DOCTOR'));

router.get('/me', ctrl.getMyProfile);
router.get('/appointments', ctrl.listMyAppointments);
router.get('/appointments/:appointmentId', ctrl.getAppointmentDetail);
router.post('/appointments/:appointmentId/visit-note', validate(visitNoteSchema), ctrl.submitVisitNote);

module.exports = router;
