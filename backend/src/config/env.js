require('dotenv').config();

function bool(val, fallback = false) {
  if (val === undefined) return fallback;
  return String(val).toLowerCase() === 'true';
}

function num(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

const env = {
  PORT: num(process.env.PORT, 4000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  CORS_ORIGIN: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()),
  APP_BASE_URL: process.env.APP_BASE_URL || 'http://localhost:4000',
  FRONTEND_BASE_URL: process.env.FRONTEND_BASE_URL || 'http://localhost:5173',

  DATABASE_URL: process.env.DATABASE_URL,

  JWT_SECRET: process.env.JWT_SECRET || 'dev-secret-change-me',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  BCRYPT_SALT_ROUNDS: num(process.env.BCRYPT_SALT_ROUNDS, 10),

  SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL || 'admin@clinic.test',
  SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!',
  SEED_ADMIN_NAME: process.env.SEED_ADMIN_NAME || 'Clinic Admin',

  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || '',
  ANTHROPIC_MODEL: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6',
  LLM_TIMEOUT_MS: num(process.env.LLM_TIMEOUT_MS, 15000),
  LLM_MAX_RETRIES: num(process.env.LLM_MAX_RETRIES, 2),

  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: num(process.env.SMTP_PORT, 587),
  SMTP_SECURE: bool(process.env.SMTP_SECURE, false),
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,
  EMAIL_FROM: process.env.EMAIL_FROM || 'City Clinic <no-reply@clinic.test>',
  EMAIL_DEV_MODE: bool(process.env.EMAIL_DEV_MODE, true),

  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
  GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:4000/api/calendar/google/callback',

  SLOT_HOLD_MINUTES: num(process.env.SLOT_HOLD_MINUTES, 10),
  JOB_SLOT_CLEANUP_CRON: process.env.JOB_SLOT_CLEANUP_CRON || '*/1 * * * *',
  JOB_EMAIL_RETRY_CRON: process.env.JOB_EMAIL_RETRY_CRON || '*/2 * * * *',
  JOB_MEDICATION_REMINDER_CRON: process.env.JOB_MEDICATION_REMINDER_CRON || '*/5 * * * *',
  JOB_APPOINTMENT_REMINDER_CRON: process.env.JOB_APPOINTMENT_REMINDER_CRON || '*/15 * * * *',
};

if (!env.DATABASE_URL) {
  // eslint-disable-next-line no-console
  console.warn('[env] DATABASE_URL is not set — the API will fail to connect to the database.');
}

module.exports = env;
