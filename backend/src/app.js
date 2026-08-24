const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth.routes');
const appointmentRoutes = require('./routes/appointment.routes');
const doctorRoutes = require('./routes/doctor.routes');
const adminRoutes = require('./routes/admin.routes');
const calendarRoutes = require('./routes/calendar.routes');

const app = express();

app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: '1mb' }));

app.get('/health', (req, res) => res.json({ ok: true, service: 'healthcare-appointment-backend', time: new Date().toISOString() }));

app.use('/api/auth', authRoutes);
app.use('/api', appointmentRoutes); // /api/doctors/*, /api/appointments/*
app.use('/api/doctor', doctorRoutes); // doctor portal (role: DOCTOR)
app.use('/api/admin', adminRoutes); // admin portal (role: ADMIN)
app.use('/api/calendar', calendarRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
