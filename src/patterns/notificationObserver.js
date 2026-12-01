/**
 * DESIGN PATTERN 3: OBSERVER PATTERN (Behavioral)
 * -----------------------------------------------
 * Purpose:
 *   Defines a one-to-many dependency between `EventNotifier` (the Subject)
 *   and multiple notification listeners (Observers). Whenever a campus event
 *   is created, updated, deleted, or an RSVP is confirmed, all subscribed
 *   observers are notified automatically.
 *
 * Why Observer here?
 *   - Decouples core event/RSVP business logic from notification delivery.
 *   - Makes it trivial to plug in new channels (DB persistence, console logs,
 *     email/SMS alerts in the future) without changing EventService.
 */

const DatabaseSingleton = require('./dbSingleton');

/**
 * Subject / Publisher that maintains a list of observers and broadcasts updates.
 */
class EventNotifier {
  constructor() {
    this.observers = [];
  }

  /**
   * Registers an observer (must implement `update(payload)`).
   * @param {{ update: Function }} observer
   */
  subscribe(observer) {
    if (!observer || typeof observer.update !== 'function') {
      throw new Error('Observer must implement an update(payload) method');
    }
    if (!this.observers.includes(observer)) {
      this.observers.push(observer);
    }
  }

  /**
   * Removes an observer from the subscription list.
   * @param {{ update: Function }} observer
   */
  unsubscribe(observer) {
    this.observers = this.observers.filter((obs) => obs !== observer);
  }

  /**
   * Notifies every subscribed observer with the event payload.
   * @param {Object} payload { eventId, type, title, message }
   * @returns {Array} Results returned by each observer
   */
  notify(payload) {
    return this.observers.map((observer) => observer.update(payload));
  }

  /**
   * Clears all registered observers (helpful in tests).
   */
  clearObservers() {
    this.observers = [];
  }
}

/**
 * Concrete Observer 1: Persists notifications into the SQLite `notifications` table.
 */
class DatabaseNotificationObserver {
  constructor(dbProvider = () => DatabaseSingleton.getInstance().getConnection()) {
    this.dbProvider = dbProvider;
  }

  update(payload) {
    const db = this.dbProvider();
    const stmt = db.prepare(`
      INSERT INTO notifications (event_id, type, title, message)
      VALUES (?, ?, ?, ?)
    `);
    const info = stmt.run(
      payload.eventId || null,
      payload.type || 'ANNOUNCEMENT',
      payload.title,
      payload.message
    );
    return { id: info.lastInsertRowid, ...payload };
  }
}

/**
 * Concrete Observer 2: Logs notification activity to the server console.
 */
class ConsoleLogObserver {
  constructor(logger = console.log) {
    this.logger = logger;
  }

  update(payload) {
    if (process.env.NODE_ENV !== 'test') {
      this.logger(`[Notification][${payload.type}] ${payload.title}: ${payload.message}`);
    }
    return { logged: true, type: payload.type };
  }
}

// Create a shared application-level EventNotifier pre-wired with default observers
const eventNotifier = new EventNotifier();
eventNotifier.subscribe(new DatabaseNotificationObserver());
eventNotifier.subscribe(new ConsoleLogObserver());

module.exports = {
  EventNotifier,
  DatabaseNotificationObserver,
  ConsoleLogObserver,
  eventNotifier,
};
