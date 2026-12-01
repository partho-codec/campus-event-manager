/**
 * DESIGN PATTERN 1: SINGLETON PATTERN (Creational)
 * ------------------------------------------------
 * Purpose:
 *   Ensures that only ONE SQLite database connection instance is created
 *   and shared across the entire Campus Event Manager application.
 *
 * Why Singleton here?
 *   - Prevents opening redundant SQLite file handles and avoids lock contention.
 *   - Centralizes schema initialization and pragma settings (e.g. foreign keys).
 *   - Supports an in-memory database (`:memory:`) during automated Jest tests.
 */

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

class DatabaseSingleton {
  constructor(dbPath) {
    // Enforce the Singleton constraint: return existing instance if already created
    if (DatabaseSingleton.instance) {
      return DatabaseSingleton.instance;
    }

    const resolvedPath =
      dbPath ||
      process.env.DB_PATH ||
      path.join(__dirname, '..', '..', 'data', 'campus_events.db');

    // Ensure the parent directory exists when using a file-backed SQLite database
    if (resolvedPath !== ':memory:') {
      const dir = path.dirname(resolvedPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }

    this.dbPath = resolvedPath;
    this.connection = new Database(resolvedPath);
    this.connection.pragma('foreign_keys = ON');
    this._initializeSchema();

    DatabaseSingleton.instance = this;
  }

  /**
   * Static global access point for the single DatabaseSingleton instance.
   * @param {string} [dbPath] Optional database path (used mainly for tests).
   * @returns {DatabaseSingleton}
   */
  static getInstance(dbPath) {
    if (!DatabaseSingleton.instance) {
      DatabaseSingleton.instance = new DatabaseSingleton(dbPath);
    }
    return DatabaseSingleton.instance;
  }

  /**
   * Returns the underlying better-sqlite3 Database connection.
   */
  getConnection() {
    return this.connection;
  }

  /**
   * Creates all required tables for the 5 functional modules if they do not exist.
   */
  _initializeSchema() {
    this.connection.exec(`
      -- Module 1: User Authentication (Student & Admin)
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('student', 'admin')) DEFAULT 'student',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      -- Module 4: Venue & Resource Management
      CREATE TABLE IF NOT EXISTS venues (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        location TEXT NOT NULL,
        capacity INTEGER NOT NULL CHECK(capacity > 0),
        resources TEXT DEFAULT '',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      -- Module 2: Event Management
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('Workshop', 'Seminar', 'Cultural')),
        event_date TEXT NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        seat_limit INTEGER NOT NULL CHECK(seat_limit > 0),
        venue_id INTEGER,
        organizer_id INTEGER,
        metadata TEXT DEFAULT '{}',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (venue_id) REFERENCES venues(id) ON DELETE SET NULL,
        FOREIGN KEY (organizer_id) REFERENCES users(id) ON DELETE SET NULL
      );

      -- Module 3: Event Registration / RSVP
      CREATE TABLE IF NOT EXISTS registrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        registered_at TEXT DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(event_id, user_id),
        FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      -- Module 5: Notifications & Announcements
      CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        is_read INTEGER NOT NULL DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL
      );
    `);
  }

  /**
   * Closes the active SQLite connection and resets the Singleton reference.
   * Useful for graceful server shutdown and isolating unit/integration tests.
   */
  static resetInstance() {
    if (DatabaseSingleton.instance) {
      if (DatabaseSingleton.instance.connection && DatabaseSingleton.instance.connection.open) {
        DatabaseSingleton.instance.connection.close();
      }
      DatabaseSingleton.instance = null;
    }
  }
}

DatabaseSingleton.instance = null;

module.exports = DatabaseSingleton;
