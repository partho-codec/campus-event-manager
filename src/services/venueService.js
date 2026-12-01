/**
 * Module 4: Venue & Resource Management Service
 * Handles venue CRUD and prevents double-booking of venues on overlapping time slots.
 */

const DatabaseSingleton = require('../patterns/dbSingleton');
const HttpError = require('../utils/httpError');

function getDb(dbOverride) {
  return dbOverride || DatabaseSingleton.getInstance().getConnection();
}

function listVenues(dbOverride) {
  const db = getDb(dbOverride);
  return db.prepare('SELECT * FROM venues ORDER BY name ASC').all();
}

function getVenueById(venueId, dbOverride) {
  const db = getDb(dbOverride);
  const venue = db.prepare('SELECT * FROM venues WHERE id = ?').get(venueId);
  if (!venue) {
    throw new HttpError(404, 'Venue not found.');
  }
  return venue;
}

function createVenue({ name, location, capacity, resources = '' }, dbOverride) {
  if (!name || !name.trim()) {
    throw new HttpError(400, 'Venue name is required.');
  }
  if (!location || !location.trim()) {
    throw new HttpError(400, 'Venue location is required.');
  }
  const numericCapacity = Number(capacity);
  if (!Number.isInteger(numericCapacity) || numericCapacity <= 0) {
    throw new HttpError(400, 'Venue capacity must be a positive integer.');
  }

  const db = getDb(dbOverride);
  const duplicate = db.prepare('SELECT id FROM venues WHERE LOWER(name) = LOWER(?)').get(name.trim());
  if (duplicate) {
    throw new HttpError(409, `A venue named "${name.trim()}" already exists.`);
  }

  const info = db
    .prepare('INSERT INTO venues (name, location, capacity, resources) VALUES (?, ?, ?, ?)')
    .run(name.trim(), location.trim(), numericCapacity, String(resources || '').trim());

  return getVenueById(Number(info.lastInsertRowid), db);
}

function updateVenue(venueId, updates, dbOverride) {
  const db = getDb(dbOverride);
  const existing = getVenueById(venueId, db);

  const name = updates.name !== undefined ? String(updates.name).trim() : existing.name;
  const location = updates.location !== undefined ? String(updates.location).trim() : existing.location;
  const capacity = updates.capacity !== undefined ? Number(updates.capacity) : existing.capacity;
  const resources =
    updates.resources !== undefined ? String(updates.resources).trim() : existing.resources;

  if (!name) {
    throw new HttpError(400, 'Venue name cannot be empty.');
  }
  if (!location) {
    throw new HttpError(400, 'Venue location cannot be empty.');
  }
  if (!Number.isInteger(capacity) || capacity <= 0) {
    throw new HttpError(400, 'Venue capacity must be a positive integer.');
  }

  db.prepare('UPDATE venues SET name = ?, location = ?, capacity = ?, resources = ? WHERE id = ?').run(
    name,
    location,
    capacity,
    resources,
    venueId
  );

  return getVenueById(venueId, db);
}

function deleteVenue(venueId, dbOverride) {
  const db = getDb(dbOverride);
  getVenueById(venueId, db);
  db.prepare('DELETE FROM venues WHERE id = ?').run(venueId);
  return { deleted: true, id: Number(venueId) };
}

/**
 * Checks whether a venue is already booked for an overlapping time window on the same date.
 * Two time ranges [start1, end1) and [start2, end2) overlap iff start1 < end2 AND end1 > start2.
 *
 * @returns {Object|null} The conflicting event row, or null if the venue is available.
 */
function findVenueConflict({ venue_id, event_date, start_time, end_time, excludeEventId = null }, dbOverride) {
  if (!venue_id) {
    return null;
  }
  const db = getDb(dbOverride);
  let sql = `
    SELECT id, title, event_date, start_time, end_time
    FROM events
    WHERE venue_id = ?
      AND event_date = ?
      AND start_time < ?
      AND end_time > ?
  `;
  const params = [Number(venue_id), event_date, end_time, start_time];

  if (excludeEventId !== null && excludeEventId !== undefined) {
    sql += ' AND id != ?';
    params.push(Number(excludeEventId));
  }

  return db.prepare(sql).get(...params) || null;
}

/**
 * Returns all venues that have NO conflicting booking during the requested date/time slot.
 */
function getAvailableVenues({ event_date, start_time, end_time }, dbOverride) {
  if (!event_date || !start_time || !end_time) {
    throw new HttpError(400, 'event_date, start_time, and end_time query parameters are required.');
  }
  if (start_time >= end_time) {
    throw new HttpError(400, 'end_time must be after start_time.');
  }

  const db = getDb(dbOverride);
  return db
    .prepare(`
      SELECT v.*
      FROM venues v
      WHERE v.id NOT IN (
        SELECT e.venue_id
        FROM events e
        WHERE e.venue_id IS NOT NULL
          AND e.event_date = ?
          AND e.start_time < ?
          AND e.end_time > ?
      )
      ORDER BY v.name ASC
    `)
    .all(event_date, end_time, start_time);
}

module.exports = {
  listVenues,
  getVenueById,
  createVenue,
  updateVenue,
  deleteVenue,
  findVenueConflict,
  getAvailableVenues,
};
