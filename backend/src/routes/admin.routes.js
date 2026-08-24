const router = require('express').Router();
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { createDoctorSchema, updateDoctorSchema, createLeaveSchema } = require('../validators/admin.validators');
const ctrl = require('../controllers/admin.controller');

router.use(requireAuth(), requireRole('ADMIN'));

router.post('/doctors', validate(createDoctorSchema), ctrl.createDoctor);
router.get('/doctors', ctrl.listDoctors);
router.get('/doctors/:doctorId', ctrl.getDoctor);
router.patch('/doctors/:doctorId', validate(updateDoctorSchema), ctrl.updateDoctor);
router.post('/doctors/:doctorId/deactivate', ctrl.deactivateDoctor);

router.post('/doctors/:doctorId/leaves', validate(createLeaveSchema), ctrl.createLeave);
router.get('/doctors/:doctorId/leaves', ctrl.listLeaves);
router.delete('/doctors/:doctorId/leaves/:leaveId', ctrl.removeLeave);

module.exports = router;
