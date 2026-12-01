/**
 * Unit Tests with Jest Mocks (jest.mock & jest.fn)
 * ------------------------------------------------
 * Demonstrates strict unit-test isolation by mocking BOTH:
 *  1. The SQLite DatabaseSingleton layer (`src/patterns/dbSingleton`)
 *  2. The Observer Notification service (`src/patterns/notificationObserver`)
 *
 * No real SQLite database or disk I/O is touched during this test suite.
 */

jest.mock('../src/patterns/dbSingleton', () => ({
  getInstance: jest.fn(),
}));

jest.mock('../src/patterns/notificationObserver', () => ({
  eventNotifier: {
    notify: jest.fn(),
  },
}));

const DatabaseSingleton = require('../src/patterns/dbSingleton');
const { eventNotifier } = require('../src/patterns/notificationObserver');
const eventService = require('../src/services/eventService');
const rsvpService = require('../src/services/rsvpService');
const notificationService = require('../src/services/notificationService');

describe('Isolated Service Unit Tests (Mocked DB + Mocked Notification Observer)', () => {
  let mockDb;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDb = {
      prepare: jest.fn(),
    };
    DatabaseSingleton.getInstance.mockReturnValue({
      getConnection: () => mockDb,
    });
  });

  test('eventService.createEvent inserts via mocked DB and triggers mocked notificationObserver', () => {
    const mockInsertRun = jest.fn().mockReturnValue({ lastInsertRowid: 42 });
    const mockSelectEventGet = jest.fn().mockReturnValue({
      id: 42,
      title: 'Mocked Jest Workshop',
      description: 'Learn unit test mocking',
      type: 'Workshop',
      event_date: '2026-12-25',
      start_time: '09:00',
      end_time: '11:00',
      seat_limit: 25,
      venue_id: null,
      venue_name: null,
      registered_count: 0,
      metadata: JSON.stringify({ certificateProvided: true }),
    });

    mockDb.prepare.mockImplementation((sql) => {
      if (sql.includes('INSERT INTO events')) {
        return { run: mockInsertRun };
      }
      if (sql.includes('FROM events e')) {
        return { get: mockSelectEventGet };
      }
      throw new Error(`Unexpected SQL in mock: ${sql}`);
    });

    const created = eventService.createEvent(
      {
        title: 'Mocked Jest Workshop',
        description: 'Learn unit test mocking',
        type: 'Workshop',
        event_date: '2026-12-25',
        start_time: '09:00',
        end_time: '11:00',
        seat_limit: 25,
      },
      1
    );

    expect(created.id).toBe(42);
    expect(created.seats_remaining).toBe(25);
    expect(mockInsertRun).toHaveBeenCalledTimes(1);
    expect(eventNotifier.notify).toHaveBeenCalledTimes(1);
    expect(eventNotifier.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 42,
        type: 'EVENT_CREATED',
        title: 'New Workshop: Mocked Jest Workshop',
      })
    );
  });

  test('eventService.createEvent rejects venue double-booking without calling notifier', () => {
    mockDb.prepare.mockImplementation((sql) => {
      if (sql.includes('FROM venues WHERE id = ?')) {
        return { get: jest.fn().mockReturnValue({ id: 3, name: 'Seminar Hall B', capacity: 80 }) };
      }
      if (sql.includes('FROM events') && sql.includes('venue_id = ?')) {
        return {
          get: jest.fn().mockReturnValue({
            id: 10,
            title: 'Existing Morning Talk',
            event_date: '2026-12-25',
            start_time: '10:00',
            end_time: '12:00',
          }),
        };
      }
      throw new Error(`Unexpected SQL in mock: ${sql}`);
    });

    expect(() =>
      eventService.createEvent(
        {
          title: 'Conflicting Seminar',
          description: 'Overlaps with Existing Morning Talk',
          type: 'Seminar',
          event_date: '2026-12-25',
          start_time: '11:00',
          end_time: '13:00',
          seat_limit: 40,
          venue_id: 3,
        },
        1
      )
    ).toThrow(/already booked/);

    expect(eventNotifier.notify).not.toHaveBeenCalled();
  });

  test('rsvpService.registerForEvent enforces seat limit using mocked DB and skips notifier when full', () => {
    mockDb.prepare.mockImplementation((sql) => {
      if (sql.includes('FROM events e')) {
        return {
          get: jest.fn().mockReturnValue({
            id: 7,
            title: 'Full Workshop',
            seat_limit: 20,
            registered_count: 20,
          }),
        };
      }
      if (sql.includes('FROM registrations WHERE event_id = ? AND user_id = ?')) {
        return { get: jest.fn().mockReturnValue(undefined) };
      }
      throw new Error(`Unexpected SQL in mock: ${sql}`);
    });

    expect(() =>
      rsvpService.registerForEvent(7, { id: 99, name: 'Late Student' })
    ).toThrow(/is full\. No seats remaining/);

    expect(eventNotifier.notify).not.toHaveBeenCalled();
  });

  test('rsvpService.registerForEvent inserts registration and notifies observer when seats are available', () => {
    const mockInsertReg = jest.fn().mockReturnValue({ lastInsertRowid: 101 });

    mockDb.prepare.mockImplementation((sql) => {
      if (sql.includes('FROM events e')) {
        return {
          get: jest.fn().mockReturnValue({
            id: 7,
            title: 'Open Seminar',
            seat_limit: 20,
            registered_count: 5,
          }),
        };
      }
      if (sql.includes('FROM registrations WHERE event_id = ? AND user_id = ?')) {
        return { get: jest.fn().mockReturnValue(undefined) };
      }
      if (sql.includes('INSERT INTO registrations')) {
        return { run: mockInsertReg };
      }
      throw new Error(`Unexpected SQL in mock: ${sql}`);
    });

    const result = rsvpService.registerForEvent(7, { id: 12, name: 'Alex Student' });

    expect(result.id).toBe(101);
    expect(result.seats_remaining).toBe(14);
    expect(mockInsertReg).toHaveBeenCalledWith(7, 12);
    expect(eventNotifier.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 7,
        type: 'RSVP_CONFIRMED',
      })
    );
  });

  test('notificationService.createAnnouncement delegates directly to mocked notifier', () => {
    eventNotifier.notify.mockReturnValue([
      { id: 5, type: 'ANNOUNCEMENT', title: 'Exam Room Change', message: 'Moved to Hall A' },
    ]);

    const res = notificationService.createAnnouncement({
      title: 'Exam Room Change',
      message: 'Moved to Hall A',
    });

    expect(eventNotifier.notify).toHaveBeenCalledWith({
      eventId: null,
      type: 'ANNOUNCEMENT',
      title: 'Exam Room Change',
      message: 'Moved to Hall A',
    });
    expect(res.id).toBe(5);
  });
});
