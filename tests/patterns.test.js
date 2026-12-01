/**
 * Unit Tests for the 3 Design Patterns:
 *  1. Singleton Pattern (DatabaseSingleton)
 *  2. Factory Pattern (EventFactory)
 *  3. Observer Pattern (EventNotifier + Observers)
 */

const DatabaseSingleton = require('../src/patterns/dbSingleton');
const {
  EventFactory,
  WorkshopEvent,
  SeminarEvent,
  CulturalEvent,
} = require('../src/patterns/eventFactory');
const {
  EventNotifier,
  DatabaseNotificationObserver,
  ConsoleLogObserver,
} = require('../src/patterns/notificationObserver');

describe('Design Pattern 1: Singleton Pattern (DatabaseSingleton)', () => {
  afterEach(() => {
    DatabaseSingleton.resetInstance();
  });

  test('getInstance() always returns the exact same instance', () => {
    const first = DatabaseSingleton.getInstance(':memory:');
    const second = DatabaseSingleton.getInstance(':memory:');
    const third = new DatabaseSingleton(':memory:');

    expect(first).toBe(second);
    expect(first).toBe(third);
    expect(first.getConnection()).toBe(second.getConnection());
  });

  test('resetInstance() closes the connection and allows a fresh instance', () => {
    const first = DatabaseSingleton.getInstance(':memory:');
    const firstConn = first.getConnection();
    expect(firstConn.open).toBe(true);

    DatabaseSingleton.resetInstance();
    expect(firstConn.open).toBe(false);

    const fresh = DatabaseSingleton.getInstance(':memory:');
    expect(fresh).not.toBe(first);
    expect(fresh.getConnection().open).toBe(true);
  });
});

describe('Design Pattern 2: Factory Pattern (EventFactory)', () => {
  const basePayload = {
    title: 'Design Patterns Deep Dive',
    description: 'Interactive engineering session',
    event_date: '2026-12-20',
    start_time: '10:00',
    end_time: '12:00',
  };

  test('creates a WorkshopEvent with workshop-specific defaults', () => {
    const event = EventFactory.createEvent('Workshop', basePayload);
    expect(event).toBeInstanceOf(WorkshopEvent);
    expect(event.type).toBe('Workshop');
    expect(event.seat_limit).toBe(35);
    expect(event.metadata.certificateProvided).toBe(true);
    expect(event.metadata.requiresMaterials).toBe(true);
  });

  test('creates a SeminarEvent with seminar-specific defaults', () => {
    const event = EventFactory.createEvent('seminar', basePayload);
    expect(event).toBeInstanceOf(SeminarEvent);
    expect(event.type).toBe('Seminar');
    expect(event.seat_limit).toBe(80);
    expect(event.metadata.qaSessionIncluded).toBe(true);
  });

  test('creates a CulturalEvent with cultural-specific defaults', () => {
    const event = EventFactory.createEvent('CULTURAL', { ...basePayload, seat_limit: 150 });
    expect(event).toBeInstanceOf(CulturalEvent);
    expect(event.type).toBe('Cultural');
    expect(event.seat_limit).toBe(150);
    expect(event.metadata.stageRequired).toBe(true);
  });

  test('throws descriptive errors for invalid event types or invalid schedules', () => {
    expect(() => EventFactory.createEvent('Hackathon', basePayload)).toThrow(/Unsupported event type/);
    expect(() => EventFactory.createEvent('', basePayload)).toThrow(/Event type is required/);
    expect(() =>
      EventFactory.createEvent('Workshop', { ...basePayload, title: '  ' })
    ).toThrow(/title is required/);
    expect(() =>
      EventFactory.createEvent('Workshop', { ...basePayload, start_time: '14:00', end_time: '12:00' })
    ).toThrow(/end_time must be after start_time/);
  });
});

describe('Design Pattern 3: Observer Pattern (EventNotifier)', () => {
  afterEach(() => {
    DatabaseSingleton.resetInstance();
  });

  test('notifies all subscribed observers and stops notifying unsubscribed ones', () => {
    const notifier = new EventNotifier();
    const observerA = { update: jest.fn(() => 'A-ok') };
    const observerB = { update: jest.fn(() => 'B-ok') };

    notifier.subscribe(observerA);
    notifier.subscribe(observerB);

    const payload = {
      eventId: 1,
      type: 'EVENT_CREATED',
      title: 'New Workshop',
      message: 'Workshop scheduled for tomorrow.',
    };

    const results = notifier.notify(payload);
    expect(results).toEqual(['A-ok', 'B-ok']);
    expect(observerA.update).toHaveBeenCalledTimes(1);
    expect(observerA.update).toHaveBeenCalledWith(payload);
    expect(observerB.update).toHaveBeenCalledTimes(1);

    notifier.unsubscribe(observerB);
    notifier.notify(payload);
    expect(observerA.update).toHaveBeenCalledTimes(2);
    expect(observerB.update).toHaveBeenCalledTimes(1);
  });

  test('throws when subscribing an object without an update() method', () => {
    const notifier = new EventNotifier();
    expect(() => notifier.subscribe({})).toThrow(/must implement an update/);
  });

  test('DatabaseNotificationObserver persists notification rows into SQLite', () => {
    const db = DatabaseSingleton.getInstance(':memory:').getConnection();
    const dbObserver = new DatabaseNotificationObserver(() => db);

    const saved = dbObserver.update({
      eventId: null,
      type: 'ANNOUNCEMENT',
      title: 'Campus Closure Notice',
      message: 'Library closes at 8 PM today.',
    });

    expect(saved.id).toBeDefined();
    const row = db.prepare('SELECT * FROM notifications WHERE id = ?').get(saved.id);
    expect(row.title).toBe('Campus Closure Notice');
    expect(row.type).toBe('ANNOUNCEMENT');
  });

  test('ConsoleLogObserver calls logger when outside test silence mode', () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    const mockLogger = jest.fn();
    const consoleObserver = new ConsoleLogObserver(mockLogger);

    consoleObserver.update({
      type: 'EVENT_CREATED',
      title: 'Demo',
      message: 'Hello',
    });

    expect(mockLogger).toHaveBeenCalledWith('[Notification][EVENT_CREATED] Demo: Hello');
    process.env.NODE_ENV = prevEnv;
  });
});

describe('Initial Database Seeding (seedService)', () => {
  const { seedDatabaseIfEmpty } = require('../src/services/seedService');

  afterEach(() => {
    DatabaseSingleton.resetInstance();
  });

  test('seeds demo users, venues, and 3 sample events once and is idempotent', () => {
    const db = DatabaseSingleton.getInstance(':memory:').getConnection();
    expect(seedDatabaseIfEmpty(db)).toBe(true);
    expect(seedDatabaseIfEmpty(db)).toBe(false);

    expect(db.prepare('SELECT COUNT(*) AS c FROM users').get().c).toBe(2);
    expect(db.prepare('SELECT COUNT(*) AS c FROM venues').get().c).toBe(3);
    expect(db.prepare('SELECT COUNT(*) AS c FROM events').get().c).toBe(3);
  });
});
