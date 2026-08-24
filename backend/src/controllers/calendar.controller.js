const jwt = require('jsonwebtoken');
const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const calendarService = require('../services/calendarService');
const logger = require('../utils/logger');

// The OAuth callback is a plain browser redirect from Google — it carries no
// Authorization header — so we thread the userId through as a short-lived
// signed `state` token instead of trusting a raw query param.
const connect = asyncHandler(async (req, res) => {
  const state = jwt.sign({ sub: req.user.id }, env.JWT_SECRET, { expiresIn: '10m' });
  const url = calendarService.getAuthUrl(state);
  res.json({ url });
});

const callback = asyncHandler(async (req, res) => {
  const { code, state, error } = req.query;
  const redirectBase = `${env.FRONTEND_BASE_URL}/calendar-connected`;

  if (error) return res.redirect(`${redirectBase}?status=denied`);
  if (!code || !state) return res.redirect(`${redirectBase}?status=error`);

  try {
    const payload = jwt.verify(state, env.JWT_SECRET);
    await calendarService.handleOAuthCallback(payload.sub, code);
    return res.redirect(`${redirectBase}?status=success`);
  } catch (err) {
    logger.error('[calendarController] OAuth callback failed:', err.message);
    return res.redirect(`${redirectBase}?status=error`);
  }
});

const status = asyncHandler(async (req, res) => {
  const connected = await calendarService.isConnected(req.user.id);
  res.json({ connected });
});

module.exports = { connect, callback, status };
