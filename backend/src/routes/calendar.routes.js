const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const ctrl = require('../controllers/calendar.controller');

router.get('/google/connect', requireAuth(), ctrl.connect);
router.get('/google/callback', ctrl.callback); // Google redirects here directly, no Authorization header
router.get('/google/status', requireAuth(), ctrl.status);

module.exports = router;
