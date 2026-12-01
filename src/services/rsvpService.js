/**
 * Module 3: Event Registration / RSVP Service
 * Handles student event registrations, duplicate prevention, and seat limit enforcement.
 */

const DatabaseSingleton = require('../patterns/dbSingleton');
const { eventNotifier } = require('../patterns/notificationObserver');
const HttpError = require('../utils/httpError');

function getDb(dbOverride) {
  return dbOverride || DatabaseSingleton.getInstance().getConnection();
}

function registerForEvent(eventId, user, dbOverride, notifierOverride = eventNotifier) {
  const db = getDb(dbOverride);

  const event = db
    .prepare(`
      SELECT e.*,
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
      FROM events e
      WHERE e.id = ?
    `)
    .get(eventId);

  if (!event) {
    throw new HttpError(404, 'Event not found.');
  }

  const alreadyRegistered = db
    .prepare('SELECT id FROM registrations WHERE event_id = ? AND user_id = ?')
    .get(eventId, user.id);

  if (alreadyRegistered) {
    throw new HttpError(409, 'You are already registered for this event.');
  }

  // Enforce seat limit check
  if (Number(event.registered_count) >= Number(event.seat_limit)) {
    throw new HttpError(400, `Event "${event.title}" is full. No seats remaining.`);
  }

  const info = db
    .prepare('INSERT INTO registrations (event_id, user_id) VALUES (?, ?)')
    .run(eventId, user.id);

  const seatsRemaining = Number(event.seat_limit) - (Number(event.registered_count) + 1);

  notifierOverride.notify({
    eventId: event.id,
    type: 'RSVP_CONFIRMED',
    title: `RSVP Confirmed: ${event.title}`,
    message: `${user.name} registered for "${event.title}". Seats remaining: ${seatsRemaining}.`,
  });

  return {
    id: Number(info.lastInsertRowid),
    event_id: Number(eventId),
    user_id: user.id,
    event_title: event.title,
    seats_remaining: seatsRemaining,
  };
}

function cancelRegistration(eventId, userId, dbOverride) {
  const db = getDb(dbOverride);
  const info = db
    .prepare('DELETE FROM registrations WHERE event_id = ? AND user_id = ?')
    .run(eventId, userId);

  if (info.changes === 0) {
    throw new HttpError(404, 'Registration not found for this event.');
  }

  return { cancelled: true, event_id: Number(eventId), user_id: userId };
}

function getUserRegistrations(userId, dbOverride) {
  const db = getDb(dbOverride);
  return db
    .prepare(`
      SELECT
        r.id AS registration_id,
        r.registered_at,
        e.id AS event_id,
        e.title,
        e.type,
        e.event_date,
        e.start_time,
        e.end_time,
        e.seat_limit,
        v.name AS venue_name,
        v.location AS venue_location
      FROM registrations r
      JOIN events e ON r.event_id = e.id
      LEFT JOIN venues v ON e.venue_id = v.id
      WHERE r.user_id = ?
      ORDER BY e.event_date ASC, e.start_time ASC
    `)
    .all(userId);
}

function getEventRegistrations(eventId, dbOverride) {
  const db = getDb(dbOverride);
  const event = db.prepare('SELECT id, title, seat_limit FROM events WHERE id = ?').get(eventId);
  if (!event) {
    throw new HttpError(404, 'Event not found.');
  }

  const attendees = db
    .prepare(`
      SELECT r.id AS registration_id, r.registered_at, u.id AS user_id, u.name, u.email, u.role
      FROM registrations r
      JOIN users u ON r.user_id = u.id
      WHERE r.event_id = ?
      ORDER BY r.registered_at ASC
    `)
    .all(eventId);

  return {
    event,
    total_registered: attendees.length,
    seats_remaining: Math.max(0, event.seat_limit - attendees.length),
    attendees,
  };
}

module.exports = {
  registerForEvent,
  cancelRegistration,
  getUserRegistrations,
  getEventRegistrations,
};
