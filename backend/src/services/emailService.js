const nodemailer = require('nodemailer');
const env = require('../config/env');
const prisma = require('../config/db');
const logger = require('../utils/logger');

let transporter = null;
function getTransporter() {
  if (env.EMAIL_DEV_MODE) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

// Backoff schedule (minutes) applied after each failed attempt, indexed by attempt number.
const BACKOFF_MINUTES = [1, 5, 15, 60, 180];

function layout(title, bodyHtml) {
  return `<!DOCTYPE html>
<html><body style="font-family:Arial,sans-serif;background:#f4f6f8;padding:24px;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;padding:32px;border:1px solid #e5e7eb;">
    <h2 style="color:#0f766e;margin-top:0;">${title}</h2>
    ${bodyHtml}
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />
    <p style="color:#9ca3af;font-size:12px;">City Clinic · This is an automated message, please do not reply directly to this email.</p>
  </div>
</body></html>`;
}

/**
 * Queues a notification (written to NotificationLog first, so the "queue"
 * survives process restarts) and attempts an immediate send. If the send
 * fails, the row is left PENDING/RETRYING and the background emailRetry job
 * will pick it up later with exponential backoff.
 */
async function queueAndSend({ appointmentId = null, toEmail, type, subject, bodyHtml }) {
  const log = await prisma.notificationLog.create({
    data: { appointmentId, toEmail, type, subject, bodyHtml: layout(subject, bodyHtml), status: 'PENDING' },
  });
  await attemptSend(log.id);
  return log;
}

async function attemptSend(notificationLogId) {
  const log = await prisma.notificationLog.findUnique({ where: { id: notificationLogId } });
  if (!log || log.status === 'SENT') return;

  try {
    if (env.EMAIL_DEV_MODE) {
      logger.info(`[emailService][DEV MODE] Would send email to ${log.toEmail}: "${log.subject}"`);
    } else {
      const t = getTransporter();
      await t.sendMail({
        from: env.EMAIL_FROM,
        to: log.toEmail,
        subject: log.subject,
        html: log.bodyHtml,
      });
    }
    await prisma.notificationLog.update({
      where: { id: log.id },
      data: { status: 'SENT', attempts: log.attempts + 1, lastAttemptAt: new Date(), lastError: null },
    });
  } catch (err) {
    const attempts = log.attempts + 1;
    const isFinal = attempts >= log.maxAttempts;
    const backoffMin = BACKOFF_MINUTES[Math.min(attempts - 1, BACKOFF_MINUTES.length - 1)];
    await prisma.notificationLog.update({
      where: { id: log.id },
      data: {
        status: isFinal ? 'FAILED' : 'RETRYING',
        attempts,
        lastAttemptAt: new Date(),
        nextAttemptAt: new Date(Date.now() + backoffMin * 60_000),
        lastError: String(err.message || err),
      },
    });
    logger.warn(`[emailService] send failed for ${log.id} (attempt ${attempts}/${log.maxAttempts}):`, err.message || err);
  }
}

/** Called by the emailRetry cron job. Retries everything currently due. */
async function retryDueNotifications(limit = 25) {
  const due = await prisma.notificationLog.findMany({
    where: { status: { in: ['PENDING', 'RETRYING'] }, nextAttemptAt: { lte: new Date() } },
    take: limit,
    orderBy: { nextAttemptAt: 'asc' },
  });
  for (const log of due) {
    // eslint-disable-next-line no-await-in-loop
    await attemptSend(log.id);
  }
  return due.length;
}

// --- Template helpers -------------------------------------------------

function fmtDateTime(d) {
  return new Date(d).toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'short' });
}

const templates = {
  bookingConfirmation: (name, otherPartyName, slotStart, role) => ({
    subject: 'Appointment Confirmed',
    html: `<p>Hi ${name},</p>
      <p>Your appointment ${role === 'PATIENT' ? `with <strong>Dr. ${otherPartyName}</strong>` : `with patient <strong>${otherPartyName}</strong>`}
      is confirmed for <strong>${fmtDateTime(slotStart)}</strong>.</p>
      <p>You'll receive a reminder before the visit. You can view or manage this appointment from your dashboard.</p>`,
  }),
  reminder: (name, otherPartyName, slotStart) => ({
    subject: 'Appointment Reminder',
    html: `<p>Hi ${name},</p><p>This is a reminder of your upcoming appointment with <strong>${otherPartyName}</strong> at <strong>${fmtDateTime(slotStart)}</strong>.</p>`,
  }),
  cancellation: (name, otherPartyName, slotStart, reason) => ({
    subject: 'Appointment Cancelled',
    html: `<p>Hi ${name},</p>
      <p>Your appointment with <strong>${otherPartyName}</strong> on <strong>${fmtDateTime(slotStart)}</strong> has been cancelled.</p>
      ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ''}
      <p>Please log in to book a new slot if needed.</p>`,
  }),
  leaveCancellation: (name, doctorName, slotStart, reason) => ({
    subject: 'Your appointment was cancelled — doctor unavailable',
    html: `<p>Hi ${name},</p>
      <p>We're sorry — Dr. ${doctorName} is unavailable on <strong>${fmtDateTime(slotStart)}</strong>${reason ? ` (${reason})` : ''},
      so your appointment has been cancelled.</p>
      <p>Please log in to rebook a new time with Dr. ${doctorName} or another doctor. We apologise for the inconvenience.</p>`,
  }),
  reschedule: (name, otherPartyName, oldSlot, newSlot) => ({
    subject: 'Appointment Rescheduled',
    html: `<p>Hi ${name},</p>
      <p>Your appointment with <strong>${otherPartyName}</strong> has moved from <strong>${fmtDateTime(oldSlot)}</strong> to <strong>${fmtDateTime(newSlot)}</strong>.</p>`,
  }),
  medicationReminder: (name, medicineName, dosage) => ({
    subject: `Medication Reminder: ${medicineName}`,
    html: `<p>Hi ${name},</p><p>It's time to take your medication: <strong>${medicineName}</strong> (${dosage}).</p>`,
  }),
  postVisitSummary: (name, doctorName, summaryHtml) => ({
    subject: 'Your Visit Summary',
    html: `<p>Hi ${name},</p><p>Here is a summary of your visit with Dr. ${doctorName}:</p><div style="background:#f0fdfa;padding:16px;border-radius:6px;">${summaryHtml}</div>`,
  }),
};

module.exports = { queueAndSend, attemptSend, retryDueNotifications, templates };
