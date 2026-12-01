/**
 * Module 5: Notifications & Announcements Service
 */

const DatabaseSingleton = require('../patterns/dbSingleton');
const { eventNotifier } = require('../patterns/notificationObserver');
const HttpError = require('../utils/httpError');

function getDb(dbOverride) {
  return dbOverride || DatabaseSingleton.getInstance().getConnection();
}

function listNotifications({ limit = 50 } = {}, dbOverride) {
  const db = getDb(dbOverride);
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  return db
    .prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT ?')
    .all(safeLimit);
}

function createAnnouncement({ title, message, event_id = null }, notifierOverride = eventNotifier) {
  if (!title || !title.trim()) {
    throw new HttpError(400, 'Announcement title is required.');
  }
  if (!message || !message.trim()) {
    throw new HttpError(400, 'Announcement message is required.');
  }

  const results = notifierOverride.notify({
    eventId: event_id || null,
    type: 'ANNOUNCEMENT',
    title: title.trim(),
    message: message.trim(),
  });

  return results[0] || { type: 'ANNOUNCEMENT', title: title.trim(), message: message.trim() };
}

function markAsRead(notificationId, dbOverride) {
  const db = getDb(dbOverride);
  const existing = db.prepare('SELECT * FROM notifications WHERE id = ?').get(notificationId);
  if (!existing) {
    throw new HttpError(404, 'Notification not found.');
  }
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(notificationId);
  return { ...existing, is_read: 1 };
}

function markAllAsRead(dbOverride) {
  const db = getDb(dbOverride);
  const info = db.prepare('UPDATE notifications SET is_read = 1 WHERE is_read = 0').run();
  return { updated: info.changes };
}

module.exports = {
  listNotifications,
  createAnnouncement,
  markAsRead,
  markAllAsRead,
};
