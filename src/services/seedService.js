/**
 * Seeds initial demo data (Admin, Student, Venues, and 3 Sample Events)
 * when the database starts empty so the app is immediately usable and testable.
 */

const DatabaseSingleton = require('../patterns/dbSingleton');
const authService = require('./authService');
const venueService = require('./venueService');
const eventService = require('./eventService');

function seedDatabaseIfEmpty(dbOverride) {
  const db = dbOverride || DatabaseSingleton.getInstance().getConnection();

  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount > 0) {
    return false;
  }

  // Seed default Admin and Student demo accounts
  const { user: admin } = authService.registerUser(
    {
      name: 'Campus Admin',
      email: 'admin@campus.edu',
      password: 'password123',
      role: 'admin',
    },
    db
  );

  authService.registerUser(
    {
      name: 'Alex Student',
      email: 'student@campus.edu',
      password: 'password123',
      role: 'student',
    },
    db
  );

  // Seed 3 campus venues
  const lab = venueService.createVenue(
    {
      name: 'Innovation Lab 101',
      location: 'CS Block, 1st Floor',
      capacity: 40,
      resources: 'Workstations, Projector, Whiteboard, High-Speed Wi-Fi',
    },
    db
  );

  const seminarHall = venueService.createVenue(
    {
      name: 'Seminar Hall B',
      location: 'Academic Wing, 2nd Floor',
      capacity: 80,
      resources: 'Podium, Wireless Mics, Projector, Recording Setup',
    },
    db
  );

  const auditorium = venueService.createVenue(
    {
      name: 'Main Auditorium',
      location: 'Building A, Ground Floor',
      capacity: 200,
      resources: 'Full Stage, Concert Sound System, Dual Projectors, Stage Lighting',
    },
    db
  );

  // Seed 3 sample events (one per Factory type: Workshop, Seminar, Cultural)
  eventService.createEvent(
    {
      title: 'Full-Stack Web Design Patterns Workshop',
      description: 'Hands-on coding lab covering Singleton, Factory, and Observer patterns in Node.js.',
      type: 'Workshop',
      event_date: '2026-12-15',
      start_time: '10:00',
      end_time: '12:30',
      seat_limit: 30,
      venue_id: lab.id,
    },
    admin.id,
    db
  );

  eventService.createEvent(
    {
      title: 'AI & Modern Software Engineering Seminar',
      description: 'Guest keynote and Q&A on automated testing, CI/CD pipelines, and AI-assisted development.',
      type: 'Seminar',
      event_date: '2026-12-18',
      start_time: '14:00',
      end_time: '16:00',
      seat_limit: 75,
      venue_id: seminarHall.id,
    },
    admin.id,
    db
  );

  eventService.createEvent(
    {
      title: 'Annual Winter Cultural Night',
      description: 'Live music, drama, dance performances, and student club showcases in the Main Auditorium.',
      type: 'Cultural',
      event_date: '2026-12-22',
      start_time: '18:00',
      end_time: '21:00',
      seat_limit: 180,
      venue_id: auditorium.id,
    },
    admin.id,
    db
  );

  return true;
}

module.exports = { seedDatabaseIfEmpty };
