const { google } = require('googleapis');
const env = require('../config/env');
const prisma = require('../config/db');
const logger = require('../utils/logger');

const SCOPES = ['https://www.googleapis.com/auth/calendar.events'];

function newOAuthClient() {
  return new google.auth.OAuth2(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_REDIRECT_URI);
}

/** Builds the URL the frontend redirects the user to in order to grant calendar access. */
function getAuthUrl(state) {
  const client = newOAuthClient();
  return client.generateAuthUrl({
    access_type: 'offline', // required to receive a refresh_token
    prompt: 'consent', // ensures a refresh_token is returned even on repeat consent
    scope: SCOPES,
    state, // carries the userId through the redirect round-trip
  });
}

/** Exchanges the OAuth callback `code` for tokens and stores them for the user. */
async function handleOAuthCallback(userId, code) {
  const client = newOAuthClient();
  const { tokens } = await client.getToken(code);

  await prisma.googleOAuthToken.upsert({
    where: { userId },
    update: {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || undefined, // keep old refresh token if Google omits a new one
      scope: tokens.scope,
      expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
    },
    create: {
      userId,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || '',
      scope: tokens.scope,
      expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
    },
  });
}

async function getAuthorizedClientForUser(userId) {
  const record = await prisma.googleOAuthToken.findUnique({ where: { userId } });
  if (!record || !record.refreshToken) return null;

  const client = newOAuthClient();
  client.setCredentials({ access_token: record.accessToken, refresh_token: record.refreshToken });

  // googleapis auto-refreshes the access token when expired; persist any new one.
  client.on('tokens', async (tokens) => {
    if (tokens.access_token) {
      await prisma.googleOAuthToken
        .update({
          where: { userId },
          data: {
            accessToken: tokens.access_token,
            expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
          },
        })
        .catch((err) => logger.warn('[calendarService] token refresh persist failed:', err.message));
    }
  });

  return client;
}

async function isConnected(userId) {
  const record = await prisma.googleOAuthToken.findUnique({ where: { userId } });
  return !!record?.refreshToken;
}

/**
 * Creates a calendar event for a single user (patient or doctor) for a given
 * appointment. Gracefully no-ops (SKIPPED_NOT_CONNECTED) if the user hasn't
 * connected Google Calendar — booking must never fail because of this.
 */
async function createEventForUser({ appointmentId, userId, summary, description, start, end, attendeeEmail }) {
  const existing = await prisma.calendarEvent.upsert({
    where: { appointmentId_userId: { appointmentId, userId } },
    update: {},
    create: { appointmentId, userId, status: 'PENDING' },
  });

  const client = await getAuthorizedClientForUser(userId);
  if (!client) {
    return prisma.calendarEvent.update({
      where: { id: existing.id },
      data: { status: 'SKIPPED_NOT_CONNECTED' },
    });
  }

  try {
    const calendar = google.calendar({ version: 'v3', auth: client });
    const event = await calendar.events.insert({
      calendarId: 'primary',
      requestBody: {
        summary,
        description,
        start: { dateTime: new Date(start).toISOString() },
        end: { dateTime: new Date(end).toISOString() },
        attendees: attendeeEmail ? [{ email: attendeeEmail }] : undefined,
        reminders: { useDefault: true },
      },
    });
    return prisma.calendarEvent.update({
      where: { id: existing.id },
      data: { status: 'SYNCED', googleEventId: event.data.id, lastError: null },
    });
  } catch (err) {
    logger.warn(`[calendarService] createEvent failed for user ${userId}:`, err.message);
    return prisma.calendarEvent.update({
      where: { id: existing.id },
      data: { status: 'FAILED', lastError: String(err.message || err) },
    });
  }
}

async function updateEventForUser({ appointmentId, userId, start, end }) {
  const record = await prisma.calendarEvent.findUnique({ where: { appointmentId_userId: { appointmentId, userId } } });
  if (!record || record.status !== 'SYNCED' || !record.googleEventId) return null;

  const client = await getAuthorizedClientForUser(userId);
  if (!client) return null;

  try {
    const calendar = google.calendar({ version: 'v3', auth: client });
    await calendar.events.patch({
      calendarId: 'primary',
      eventId: record.googleEventId,
      requestBody: {
        start: { dateTime: new Date(start).toISOString() },
        end: { dateTime: new Date(end).toISOString() },
      },
    });
    return prisma.calendarEvent.update({ where: { id: record.id }, data: { status: 'SYNCED', lastError: null } });
  } catch (err) {
    logger.warn(`[calendarService] updateEvent failed for user ${userId}:`, err.message);
    return prisma.calendarEvent.update({ where: { id: record.id }, data: { status: 'FAILED', lastError: String(err.message || err) } });
  }
}

async function deleteEventForUser({ appointmentId, userId }) {
  const record = await prisma.calendarEvent.findUnique({ where: { appointmentId_userId: { appointmentId, userId } } });
  if (!record) return null;
  if (record.status === 'SYNCED' && record.googleEventId) {
    const client = await getAuthorizedClientForUser(userId);
    if (client) {
      try {
        const calendar = google.calendar({ version: 'v3', auth: client });
        await calendar.events.delete({ calendarId: 'primary', eventId: record.googleEventId });
      } catch (err) {
        // Event may already be deleted on Google's side (404) — treat as success either way,
        // since the end goal (no stray event on the user's calendar) is achieved.
        logger.warn(`[calendarService] deleteEvent warning for user ${userId}:`, err.message);
      }
    }
  }
  return prisma.calendarEvent.delete({ where: { id: record.id } }).catch(() => null);
}

module.exports = {
  getAuthUrl,
  handleOAuthCallback,
  isConnected,
  createEventForUser,
  updateEventForUser,
  deleteEventForUser,
};
