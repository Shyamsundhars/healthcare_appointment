# City Clinic — Healthcare Appointment & Follow-up Manager

A full-stack appointment platform with separate **patient**, **doctor**, and **admin** portals.
Patients book slots and describe symptoms in advance; an LLM turns that into a triage summary for
the doctor; after the visit the doctor's notes become a plain-language summary and medication
schedule for the patient — all backed by reliable email and Google Calendar notifications.

```
healthcare-appointment-manager/
├── backend/     Node.js + Express + Prisma + PostgreSQL API
├── frontend/    React + Vite + Tailwind CSS
├── README.md            (this file)
└── SYSTEM_DESIGN.md      800-word design write-up
```

---

## 1. Tech stack

| Layer      | Choice                                                                 |
|------------|-------------------------------------------------------------------------|
| Backend    | Node.js, Express, Prisma ORM                                            |
| Database   | PostgreSQL                                                              |
| Auth       | JWT (role-based: `PATIENT` / `DOCTOR` / `ADMIN`)                        |
| LLM        | Anthropic Claude (`@anthropic-ai/sdk`)                                  |
| Email      | Nodemailer (any SMTP provider — SendGrid, Mailgun, Gmail, Mailtrap…)    |
| Calendar   | Google Calendar API via OAuth 2.0 (`googleapis`)                        |
| Jobs       | `node-cron`, backed by DB tables (no Redis/queue service required)      |
| Frontend   | React 18, React Router, Tailwind CSS, Vite                              |

---

## 2. Local setup

### Prerequisites
- Node.js 18+
- A PostgreSQL database — the fastest free option is [Neon](https://neon.tech) or
  [Supabase](https://supabase.com) (both give you a `DATABASE_URL` in under a minute).
  Railway/Render Postgres add-ons also work.

### Backend

```bash
cd backend
cp .env.example .env        # fill in DATABASE_URL at minimum; see section 6 for the rest
npm install
npm run prisma:migrate      # creates tables from prisma/schema.prisma
npm run seed                # creates the initial admin account (prints the login)
npm run dev                 # starts the API on http://localhost:4000
```

`EMAIL_DEV_MODE=true` (the default) logs emails to the console instead of sending them, and
`ANTHROPIC_API_KEY` left blank makes the LLM service fall back to its rule-based summaries — so
the whole booking flow works out of the box with zero external credentials. Fill in real
credentials (section 6) to see actual emails, calendar events, and AI summaries.

### Frontend

```bash
cd frontend
cp .env.example .env        # VITE_API_URL defaults to http://localhost:4000/api
npm install
npm run dev                 # starts on http://localhost:5173
```

### First run walkthrough
1. Log in as the seeded admin (printed by `npm run seed`).
2. Admin → **Add doctor**: create a doctor profile with a specialisation and working-hours blocks.
3. Log out, register a new **patient** account.
4. Patient → **Find a doctor** → pick a slot → describe symptoms → confirm.
5. Log in as the doctor you created → see the visit in the queue with its AI pre-visit summary →
   open it → submit clinical notes + prescription → the patient gets a plain-language summary and
   medication reminders get scheduled.

---

## 3. Database schema

Full source of truth: [`backend/prisma/schema.prisma`](backend/prisma/schema.prisma). Summary:

- **User** (role: `PATIENT`/`DOCTOR`/`ADMIN`) ← **PatientProfile** / **DoctorProfile** (1:1)
- **DoctorProfile** → **DoctorWorkingHours** (recurring weekly availability), **DoctorLeave**
  (specific unavailable dates)
- **SlotLock** — one row per `(doctorId, slotStart)` that is currently held or booked, with a
  **database-level `UNIQUE(doctorId, slotStart)` constraint**. This single constraint is what
  makes double-booking impossible even under concurrent requests (see `SYSTEM_DESIGN.md`).
- **Appointment** — `HELD → CONFIRMED → COMPLETED`, or `CANCELLED` / `EXPIRED` at any point before
  completion. Carries `slotStart`/`slotEnd` and a `holdExpiresAt` timestamp while `HELD`.
- **SymptomSubmission** — the patient's free-text symptoms plus the LLM-derived `urgencyLevel`,
  `chiefComplaint`, and `suggestedQuestions` (1:1 with Appointment).
- **VisitNote** — the doctor's raw notes, structured `prescriptionStructured` JSON, and the
  LLM-derived `patientSummary` / `followUpSteps` (1:1 with Appointment).
- **MedicationReminder** — one row per prescribed medicine, with a parsed daily `scheduledTimes`
  array and a `startDate`/`endDate` window.
- **NotificationLog** — every email that has ever been queued, with `status`, `attempts`, and
  `nextAttemptAt`, functioning as the retry queue (no external queue service needed).
- **GoogleOAuthToken** / **CalendarEvent** — per-user OAuth tokens and per-appointment,
  per-attendee calendar sync state.

> **Note on IDs:** doctor-facing endpoints (`/api/doctors/:doctorId`, availability, leave) use the
> **`DoctorProfile.id`**. `Appointment.doctorId` stores the doctor's **`User.id`** instead (needed
> for auth/ownership checks and for addressing emails/calendar invites). Both are UUIDs and the
> code keeps them consistently scoped — see the comments in `schema.prisma` — but don't confuse
> the two if you're calling the API directly.

---

## 4. API reference

Base URL: `http://localhost:4000/api`. Authenticated routes take `Authorization: Bearer <token>`.

### Auth
| Method | Path             | Auth | Description                     |
|--------|------------------|------|----------------------------------|
| POST   | `/auth/register` | —    | Patient self-registration        |
| POST   | `/auth/login`    | —    | Login for any role               |
| GET    | `/auth/me`       | any  | Current user profile             |

### Doctor discovery & booking (patient-facing)
| Method | Path                                  | Auth        | Description                          |
|--------|----------------------------------------|-------------|----------------------------------------|
| GET    | `/doctors?specialization=&q=`          | —           | Search active doctors                  |
| GET    | `/doctors/specializations`             | —           | Distinct specialisation list           |
| GET    | `/doctors/:doctorId`                   | —           | Doctor public profile                  |
| GET    | `/doctors/:doctorId/availability`      | —           | Open slots for the next N days         |
| POST   | `/appointments/hold`                   | PATIENT     | `{ doctorId, slotStart }` → reserves a slot for `SLOT_HOLD_MINUTES` |
| POST   | `/appointments/:id/symptoms`           | PATIENT     | Submits symptoms → runs the pre-visit LLM summary |
| POST   | `/appointments/:id/confirm`            | PATIENT     | Confirms a held slot → sends emails + calendar invites |
| POST   | `/appointments/:id/reschedule`         | PATIENT     | Moves a confirmed appointment to a new slot |
| POST   | `/appointments/:id/cancel`             | PATIENT/DOCTOR/ADMIN | Cancels; frees the slot; notifies both sides |
| GET    | `/appointments/mine`                   | PATIENT     | The patient's own appointments         |
| GET    | `/appointments/:id`                    | PATIENT     | Appointment detail (incl. symptoms/visit note) |

### Doctor portal
| Method | Path                                             | Description                              |
|--------|---------------------------------------------------|-------------------------------------------|
| GET    | `/doctor/me`                                      | Own profile + working hours + leave        |
| GET    | `/doctor/appointments?status=&from=&to=`           | Own appointment queue                      |
| GET    | `/doctor/appointments/:id`                         | Appointment detail                         |
| POST   | `/doctor/appointments/:id/visit-note`              | `{ doctorNotes, prescription[] }` → runs the post-visit LLM summary, schedules medication reminders, marks appointment `COMPLETED` |

### Admin portal
| Method | Path                                              | Description                     |
|--------|-----------------------------------------------------|----------------------------------|
| POST   | `/admin/doctors`                                    | Create a doctor (login + profile + working hours) |
| GET    | `/admin/doctors`                                    | List all doctors                 |
| GET    | `/admin/doctors/:doctorId`                          | Doctor detail                    |
| PATCH  | `/admin/doctors/:doctorId`                          | Update profile / working hours   |
| POST   | `/admin/doctors/:doctorId/deactivate`               | Hide from patient search         |
| POST   | `/admin/doctors/:doctorId/leaves`                   | Mark a date unavailable → **cancels + notifies affected patients** |
| GET    | `/admin/doctors/:doctorId/leaves`                   | List leave days                  |
| DELETE | `/admin/doctors/:doctorId/leaves/:leaveId`          | Remove a leave day               |

### Google Calendar
| Method | Path                             | Description                                   |
|--------|-----------------------------------|-------------------------------------------------|
| GET    | `/calendar/google/connect`        | Returns the Google consent URL to redirect to  |
| GET    | `/calendar/google/callback`       | OAuth redirect target (Google calls this)       |
| GET    | `/calendar/google/status`         | Whether the current user has connected          |

All error responses share the shape `{ "error": { "message": "...", "code"?: "...", "details"?: ... } }`.
A slot conflict (someone else booked it first) returns `409` with `code: "SLOT_CONFLICT"`.

---

## 5. LLM prompts

Both prompts are sent to Claude (`ANTHROPIC_MODEL`, default `claude-sonnet-4-6`) and constrained to
return a single JSON object, which the backend parses and validates before storing. See
`backend/src/services/llmService.js` for the exact wrapping and validation logic.

**Pre-visit summary** (`generatePreVisitSummary`):
```
Analyse these symptoms and return: urgency level (Low / Medium / High), chief complaint,
and three suggested questions for the doctor. Symptoms: <symptoms>

Respond ONLY with a single minified JSON object, no prose, no markdown fences, in exactly this shape:
{"urgencyLevel":"LOW|MEDIUM|HIGH","chiefComplaint":"<one short sentence>","suggestedQuestions":["<q1>","<q2>","<q3>"]}
```

**Post-visit summary** (`generatePostVisitSummary`):
```
Convert these clinical notes into a patient-friendly summary with medication schedule and follow-up steps.
Clinical notes: <notes>
Prescription: <medicine — dosage, frequency, for N days; ...>

Write in plain, warm, reassuring language a non-medical patient can understand. Avoid unexplained jargon.
Respond ONLY with a single minified JSON object, no prose, no markdown fences, in exactly this shape:
{"patientSummary":"<2-4 short paragraphs as one string, using \n between paragraphs>","followUpSteps":"<1-2 sentences on what to do next / when to come back>"}
```

**Failure handling:** each call gets up to `LLM_MAX_RETRIES` retries with exponential backoff and a
`LLM_TIMEOUT_MS` timeout. If the API is unreachable, rate-limited, or returns unparseable JSON, the
service falls back to a rule-based summary (pre-visit: `MEDIUM` urgency + generic triage questions;
post-visit: a plain restatement of the doctor's notes and the structured prescription) and the row
is tagged `llmStatus: FALLBACK`. Booking and visit-note submission always succeed regardless of LLM
availability — the frontend shows a small "generated with a fallback template" note when this
happens so nothing is silently degraded.

---

## 6. Environment variables

See `backend/.env.example` and `frontend/.env.example` for the full, commented list. The essentials:

| Variable | Where | Notes |
|---|---|---|
| `DATABASE_URL` | backend | PostgreSQL connection string |
| `JWT_SECRET` | backend | Any long random string |
| `ANTHROPIC_API_KEY` | backend | Leave blank to use fallback summaries only |
| `SMTP_HOST/PORT/USER/PASS`, `EMAIL_FROM` | backend | Leave `EMAIL_DEV_MODE=true` to skip real sending |
| `GOOGLE_CLIENT_ID/SECRET`, `GOOGLE_REDIRECT_URI` | backend | See section 7 |
| `VITE_API_URL` | frontend | Points at the backend's `/api` |

---

## 7. Google Calendar setup

1. In the [Google Cloud Console](https://console.cloud.google.com/), create a project (or reuse one).
2. **APIs & Services → Library** → enable **Google Calendar API**.
3. **APIs & Services → OAuth consent screen** → configure it (External is fine for testing; add
   your own Google account as a test user while the app is unpublished).
4. **APIs & Services → Credentials → Create Credentials → OAuth client ID** → type **Web application**.
   - Authorized redirect URI: `http://localhost:4000/api/calendar/google/callback` for local dev,
     or `https://<your-backend-domain>/api/calendar/google/callback` in production.
5. Copy the generated **Client ID** and **Client Secret** into the backend `.env` as
   `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, and set `GOOGLE_REDIRECT_URI` to match exactly what
   you registered.
6. In the app, a patient or doctor connects their calendar from their dashboard ("Connect Google
   Calendar"), which redirects to Google's consent screen and back. From then on, confirming,
   rescheduling, or cancelling an appointment automatically creates/updates/deletes an event on
   **both** the patient's and doctor's calendars — independently; if only one side has connected,
   the other is silently skipped (`CalendarEvent.status = SKIPPED_NOT_CONNECTED`) without blocking
   the booking.

---

## 8. Deployment

The backend is a normal long-running Node process (it needs to, for the cron jobs) — **Render** or
**Railway** free tiers are the simplest fit. The frontend is a static Vite build — **Vercel** or
**Netlify** work well, or Render's static site product.

**Backend (Render/Railway):**
1. Push this repo to GitHub.
2. Create a new Web Service pointing at `backend/`, build command `npm install && npm run prisma:generate`,
   start command `npm run prisma:migrate:deploy && npm start`.
3. Add all `backend/.env.example` variables in the host's environment settings (use the platform's
   managed Postgres for `DATABASE_URL`).
4. After the first deploy, run `npm run seed` once (via the host's shell/console) to create the
   admin account.

**Frontend (Vercel/Netlify):**
1. Point the project at `frontend/`, build command `npm run build`, output directory `dist`.
2. Set `VITE_API_URL` to your deployed backend's `/api` URL.

**Important:** update `GOOGLE_REDIRECT_URI` (and the redirect URI registered in Google Cloud
Console), `CORS_ORIGIN`, `APP_BASE_URL`, and `FRONTEND_BASE_URL` to your real deployed URLs — the
defaults only work for local development.

> This deliverable ships as source code plus these deployment steps rather than a pre-hosted URL,
> since standing it up requires your own database, Anthropic API key, SMTP credentials, and Google
> OAuth client — all of which are account-specific and shouldn't be embedded in a shared submission.
> Following the steps above end-to-end takes about 15–20 minutes.

---

## 9. Design notes

See [`SYSTEM_DESIGN.md`](SYSTEM_DESIGN.md) for the write-up on double-booking prevention, leave
conflict handling, the slot-hold mechanism, and notification failure handling.
