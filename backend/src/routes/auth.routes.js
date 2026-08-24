const router = require('express').Router();
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { registerPatientSchema, loginSchema } = require('../validators/auth.validators');
const ctrl = require('../controllers/auth.controller');

router.post('/register', validate(registerPatientSchema), ctrl.registerPatient);
router.post('/login', validate(loginSchema), ctrl.login);
router.get('/me', requireAuth(), ctrl.me);

module.exports = router;
