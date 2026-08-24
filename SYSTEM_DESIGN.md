# System Design Write-Up

## 1. Double-booking prevention

The naive approach — read available slots, check none are taken, then write a new appointment —
has a race window: two patients can both pass the read step before either writes, and both
requests succeed. Application-level locks don't help once the app runs as more than one process,
which any real deployment eventually does.

Instead, the schema encodes the constraint directly in the database. A `SlotLock` table holds one
row per `(doctorId, slotStart)` pair that is currently reserved, with a **composite `UNIQUE`
index** on those two columns. Placing a hold or confirming a booking always inserts into this
table inside the same transaction as the `Appointment` write. If two requests race for the same
slot, both transactions attempt the same `INSERT`; the database allows only one to commit, and the
second raises a unique-constraint violation (Prisma error `P2002`). The API translates that into a
clean `409 Conflict` with `code: "SLOT_CONFLICT"`, and the frontend refreshes availability so the
patient immediately sees the slot disappear and picks another. There is no window in which both
requests can "succeed" — the guarantee comes from the database's own constraint enforcement, not
from application logic, so it holds even across multiple API instances behind a load balancer.

Rescheduling reuses the same mechanism: the transaction deletes the old `SlotLock` row and inserts
a new one for the target slot. If someone else has taken that slot meanwhile, the insert fails and
the transaction rolls back — the original booking is left untouched, not half-migrated.

## 2. Slot-hold mechanism

Booking isn't a single click — the patient describes symptoms first, and the slot shouldn't sit
unprotected while they type. When a patient picks a time, the API immediately creates the
`Appointment` (`status: HELD`) and its `SlotLock` in one transaction, with
`holdExpiresAt = now + SLOT_HOLD_MINUTES` (10 minutes by default). Because the `SlotLock` already
exists, the slot is unavailable to everyone else from the instant it's held, not just once
confirmed. The patient then submits symptoms (triggering the pre-visit LLM summary) and reviews it
before confirming, which flips the status to `CONFIRMED` and clears the expiry.

If the patient abandons the flow, a cron job (`slotHoldCleanup`, every minute) finds `HELD`
appointments past their `holdExpiresAt`, deletes their `SlotLock` rows, and marks them `EXPIRED`,
releasing the slot without the patient needing to do anything. The frontend shows a live countdown
and redirects to a "hold expired, pick again" screen if the patient is still on the symptom form
when time runs out, so the failure mode is visible rather than a silent dead end.

## 3. Doctor leave conflict handling

When an admin marks a doctor unavailable for a date, leave creation and appointment cancellation
happen in two clearly separated steps. First, the `DoctorLeave` row is written — a single fast
insert guarded by a unique `(doctorId, date)` constraint so the same day can't be recorded twice.
That row alone is enough to make the day disappear from future availability queries and slot
validation (`slotService.isValidSlot` checks it before treating any timestamp as bookable).

Second, the system looks up every `HELD` or `CONFIRMED` appointment already sitting on that date
for that doctor and cancels each one individually, reusing the same `cancelAppointment` path a
patient-initiated cancellation would use: the `SlotLock` is deleted (freeing the slot immediately,
in case the leave is later reversed), the appointment is marked `CANCELLED` with a reason
referencing the leave, and a `LEAVE_CANCELLATION` email goes to the patient explaining what
happened and inviting them to rebook. Processing appointments one at a time, rather than a single
bulk update, means one problematic row (e.g. a downstream calendar sync failure) can't stop the
rest from being cancelled and notified correctly.

## 4. Notification failure handling

Every outbound email is written to a `NotificationLog` row (`status: PENDING`) *before* the send is
attempted, so the obligation to notify someone survives even if the process crashes mid-send. A
send attempt updates the row to `SENT` on success, or to `RETRYING` with `attempts += 1` and a
`nextAttemptAt` from a backoff schedule (1m → 5m → 15m → 1h → 3h) on failure. A cron job polls for
rows due for retry every two minutes; after five failed attempts a row is marked `FAILED`
permanently rather than retried forever, keeping the queue bounded. Because the queue lives in the
same Postgres database as everything else, no additional infrastructure (Redis, a message broker)
is needed for "at-least-once, eventually-consistent" delivery. Google Calendar sync follows the
same philosophy at the row level (`CalendarEvent.status`) and is additive: a user who hasn't
connected their calendar, or whose sync fails, never blocks the underlying booking, cancellation,
or reschedule — calendar and email are best-effort side effects of a transaction that has already
committed, never gates on it.
