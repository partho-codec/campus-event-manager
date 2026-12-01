/**
 * Module 2: Event Management Service
 * Uses:
 *  - DatabaseSingleton (Singleton Pattern) for DB access
 *  - EventFactory (Factory Pattern) to construct Workshop / Seminar / Cultural events
 *  - EventNotifier (Observer Pattern) to publish notifications on create/update/delete
 *  - VenueService to prevent venue double-booking
 */

const DatabaseSingleton = require('../patterns/dbSingleton');
const { EventFactory } = require('../patterns/eventFactory');
const { eventNotifier } = require('../patterns/notificationObserver');
const venueService = require('./venueService');
const HttpError = require('../utils/httpError');

function getDb(dbOverride) {
  return dbOverride || DatabaseSingleton.getInstance().getConnection();
}

function formatEventRow(row) {
  if (!row) return null;
  let parsedMetadata = {};
  try {
    parsedMetadata = row.metadata ? JSON.parse(row.metadata) : {};
  } catch {
    parsedMetadata = {};
  }
  const registeredCount = Number(row.registered_count || 0);
  return {
    ...row,
    metadata: parsedMetadata,
    registered_count: registeredCount,
    seats_remaining: Math.max(0, Number(row.seat_limit) - registeredCount),
  };
}

function listEvents(filters = {}, dbOverride) {
  const db = getDb(dbOverride);
  const conditions = [];
  const params = [];

  if (filters.type) {
    conditions.push('LOWER(e.type) = LOWER(?)');
    params.push(filters.type);
  }
  if (filters.search) {
    conditions.push('(LOWER(e.title) LIKE LOWER(?) OR LOWER(e.description) LIKE LOWER(?))');
    params.push(`%${filters.search}%`, `%${filters.search}%`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(`
      SELECT
        e.*,
        v.name AS venue_name,
        v.location AS venue_location,
        v.capacity AS venue_capacity,
        v.resources AS venue_resources,
        u.name AS organizer_name,
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
      FROM events e
      LEFT JOIN venues v ON e.venue_id = v.id
      LEFT JOIN users u ON e.organizer_id = u.id
      ${whereClause}
      ORDER BY e.event_date ASC, e.start_time ASC
    `)
    .all(...params);

  return rows.map(formatEventRow);
}

function getEventById(eventId, dbOverride) {
  const db = getDb(dbOverride);
  const row = db
    .prepare(`
      SELECT
        e.*,
        v.name AS venue_name,
        v.location AS venue_location,
        v.capacity AS venue_capacity,
        v.resources AS venue_resources,
        u.name AS organizer_name,
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
      FROM events e
      LEFT JOIN venues v ON e.venue_id = v.id
      LEFT JOIN users u ON e.organizer_id = u.id
      WHERE e.id = ?
    `)
    .get(eventId);

  if (!row) {
    throw new HttpError(404, 'Event not found.');
  }
  return formatEventRow(row);
}

function validateVenueAssignment(record, excludeEventId, db) {
  if (!record.venue_id) {
    return;
  }

  const venue = venueService.getVenueById(record.venue_id, db);
  if (record.seat_limit > venue.capacity) {
    throw new HttpError(
      400,
      `Seat limit (${record.seat_limit}) exceeds venue "${venue.name}" capacity (${venue.capacity}).`
    );
  }

  const conflict = venueService.findVenueConflict(
    {
      venue_id: record.venue_id,
      event_date: record.event_date,
      start_time: record.start_time,
      end_time: record.end_time,
      excludeEventId,
    },
    db
  );

  if (conflict) {
    throw new HttpError(
      409,
      `Venue "${venue.name}" is already booked for "${conflict.title}" on ${conflict.event_date} (${conflict.start_time}–${conflict.end_time}).`
    );
  }
}

function createEvent(eventData, organizerId, dbOverride, notifierOverride = eventNotifier) {
  const db = getDb(dbOverride);

  // Use Factory Pattern to instantiate and validate the specialized event object
  let eventInstance;
  try {
    eventInstance = EventFactory.createEvent(eventData.type, {
      ...eventData,
      organizer_id: organizerId || eventData.organizer_id || null,
    });
  } catch (err) {
    throw new HttpError(400, err.message);
  }

  const record = eventInstance.toRecord();
  validateVenueAssignment(record, null, db);

  const info = db
    .prepare(`
      INSERT INTO events
        (title, description, type, event_date, start_time, end_time, seat_limit, venue_id, organizer_id, metadata)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      record.title,
      record.description,
      record.type,
      record.event_date,
      record.start_time,
      record.end_time,
      record.seat_limit,
      record.venue_id,
      record.organizer_id,
      record.metadata
    );

  const created = getEventById(Number(info.lastInsertRowid), db);

  // Use Observer Pattern to notify all subscribed observers about the new event
  notifierOverride.notify({
    eventId: created.id,
    type: 'EVENT_CREATED',
    title: `New ${created.type}: ${created.title}`,
    message: `Scheduled for ${created.event_date} (${created.start_time}–${created.end_time})${
      created.venue_name ? ` at ${created.venue_name}` : ''
    }. Seats available: ${created.seat_limit}.`,
  });

  return created;
}

function updateEvent(eventId, updates, dbOverride, notifierOverride = eventNotifier) {
  const db = getDb(dbOverride);
  const existing = getEventById(eventId, db);

  const merged = {
    title: updates.title !== undefined ? updates.title : existing.title,
    description: updates.description !== undefined ? updates.description : existing.description,
    type: updates.type !== undefined ? updates.type : existing.type,
    event_date: updates.event_date !== undefined ? updates.event_date : existing.event_date,
    start_time: updates.start_time !== undefined ? updates.start_time : existing.start_time,
    end_time: updates.end_time !== undefined ? updates.end_time : existing.end_time,
    seat_limit: updates.seat_limit !== undefined ? Number(updates.seat_limit) : existing.seat_limit,
    venue_id: updates.venue_id !== undefined ? updates.venue_id : existing.venue_id,
    organizer_id: existing.organizer_id,
  };

  if (merged.seat_limit < existing.registered_count) {
    throw new HttpError(
      400,
      `Seat limit (${merged.seat_limit}) cannot be lower than current registrations (${existing.registered_count}).`
    );
  }

  let eventInstance;
  try {
    eventInstance = EventFactory.createEvent(merged.type, merged);
  } catch (err) {
    throw new HttpError(400, err.message);
  }

  const record = eventInstance.toRecord();
  validateVenueAssignment(record, Number(eventId), db);

  db.prepare(`
    UPDATE events
    SET title = ?, description = ?, type = ?, event_date = ?, start_time = ?, end_time = ?,
        seat_limit = ?, venue_id = ?, metadata = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    record.title,
    record.description,
    record.type,
    record.event_date,
    record.start_time,
    record.end_time,
    record.seat_limit,
    record.venue_id,
    record.metadata,
    eventId
  );

  const updated = getEventById(Number(eventId), db);

  // Notify observers about the event update
  notifierOverride.notify({
    eventId: updated.id,
    type: 'EVENT_UPDATED',
    title: `Updated ${updated.type}: ${updated.title}`,
    message: `Updated schedule: ${updated.event_date} (${updated.start_time}–${updated.end_time})${
      updated.venue_name ? ` at ${updated.venue_name}` : ''
    }. Seat limit: ${updated.seat_limit}.`,
  });

  return updated;
}

function deleteEvent(eventId, dbOverride, notifierOverride = eventNotifier) {
  const db = getDb(dbOverride);
  const existing = getEventById(eventId, db);

  db.prepare('DELETE FROM events WHERE id = ?').run(eventId);

  // Notify observers that the event was cancelled/removed
  notifierOverride.notify({
    eventId: null,
    type: 'EVENT_DELETED',
    title: `Cancelled: ${existing.title}`,
    message: `The ${existing.type} "${existing.title}" scheduled for ${existing.event_date} has been removed.`,
  });

  return { deleted: true, id: Number(eventId), title: existing.title };
}

module.exports = {
  listEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
};
