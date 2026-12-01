/**
 * Supertest API Integration Tests
 * Covers all 5 functional modules + Swagger/OpenAPI documentation
 * using an isolated in-memory SQLite database.
 */

const request = require('supertest');
const DatabaseSingleton = require('../src/patterns/dbSingleton');
const app = require('../src/app');

describe('Campus Event Manager REST API (All 5 Modules + Swagger)', () => {
  let adminToken;
  let studentToken;
  let secondStudentToken;
  let venueId;
  let eventId;

  beforeAll(() => {
    DatabaseSingleton.resetInstance();
    DatabaseSingleton.getInstance(':memory:');
  });

  afterAll(() => {
    DatabaseSingleton.resetInstance();
  });

  // -------------------- HEALTH & SWAGGER --------------------

  describe('Health & Swagger OpenAPI Documentation', () => {
    test('GET /api/health returns 200 OK', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
    });

    test('GET /api-docs.json serves valid OpenAPI 3.0 spec with all module paths', async () => {
      const res = await request(app).get('/api-docs.json');
      expect(res.status).toBe(200);
      expect(res.body.openapi).toBe('3.0.0');
      expect(res.body.paths['/api/auth/login']).toBeDefined();
      expect(res.body.paths['/api/events']).toBeDefined();
      expect(res.body.paths['/api/rsvps']).toBeDefined();
      expect(res.body.paths['/api/venues']).toBeDefined();
      expect(res.body.paths['/api/notifications']).toBeDefined();
    });

    test('GET /api-docs/ serves Swagger UI HTML', async () => {
      const res = await request(app).get('/api-docs/');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Swagger UI');
    });
  });

  // -------------------- MODULE 1: AUTHENTICATION --------------------

  describe('Module 1: User Authentication (Student & Admin)', () => {
    test('POST /api/auth/register creates Admin and Student accounts', async () => {
      const adminRes = await request(app).post('/api/auth/register').send({
        name: 'Admin User',
        email: 'admin@test.edu',
        password: 'password123',
        role: 'admin',
      });
      expect(adminRes.status).toBe(201);
      expect(adminRes.body.user.role).toBe('admin');
      expect(adminRes.body.token).toBeTruthy();
      adminToken = adminRes.body.token;

      const studentRes = await request(app).post('/api/auth/register').send({
        name: 'Student One',
        email: 'student1@test.edu',
        password: 'password123',
        role: 'student',
      });
      expect(studentRes.status).toBe(201);
      expect(studentRes.body.user.role).toBe('student');
      studentToken = studentRes.body.token;

      const student2Res = await request(app).post('/api/auth/register').send({
        name: 'Student Two',
        email: 'student2@test.edu',
        password: 'password123',
        role: 'student',
      });
      expect(student2Res.status).toBe(201);
      secondStudentToken = student2Res.body.token;
    });

    test('POST /api/auth/register rejects duplicate email with 409', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Duplicate',
        email: 'admin@test.edu',
        password: 'password123',
      });
      expect(res.status).toBe(409);
    });

    test('POST /api/auth/login authenticates valid user and rejects wrong password', async () => {
      const okRes = await request(app).post('/api/auth/login').send({
        email: 'admin@test.edu',
        password: 'password123',
      });
      expect(okRes.status).toBe(200);
      expect(okRes.body.token).toBeTruthy();

      const badRes = await request(app).post('/api/auth/login').send({
        email: 'admin@test.edu',
        password: 'wrongpassword',
      });
      expect(badRes.status).toBe(401);
    });

    test('GET /api/auth/me returns profile with valid token and 401 without token', async () => {
      const noTokenRes = await request(app).get('/api/auth/me');
      expect(noTokenRes.status).toBe(401);

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('student1@test.edu');
    });
  });

  // -------------------- MODULE 4: VENUES & RESOURCES --------------------

  describe('Module 4: Venue & Resource Management', () => {
    test('Student cannot create a venue (403 Forbidden)', async () => {
      const res = await request(app)
        .post('/api/venues')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ name: 'Unauthorized Room', location: 'Block Z', capacity: 20 });
      expect(res.status).toBe(403);
    });

    test('Admin can create, list, and update campus venues', async () => {
      const createRes = await request(app)
        .post('/api/venues')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Tech Lab 301',
          location: 'CS Building, 3rd Floor',
          capacity: 50,
          resources: 'Projector, 50 PCs, Audio',
        });

      expect(createRes.status).toBe(201);
      venueId = createRes.body.venue.id;

      const listRes = await request(app).get('/api/venues');
      expect(listRes.status).toBe(200);
      expect(listRes.body.venues.length).toBe(1);

      const updateRes = await request(app)
        .put(`/api/venues/${venueId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ capacity: 60 });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.venue.capacity).toBe(60);
    });
  });

  // -------------------- MODULE 2: EVENT MANAGEMENT --------------------

  describe('Module 2: Event Management + Double-Booking Prevention', () => {
    test('Admin creates a Workshop event with assigned venue (seat_limit=1 for RSVP limit test)', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Node.js TDD Workshop',
          description: 'Test-driven API development with Jest & Supertest.',
          type: 'Workshop',
          event_date: '2026-12-20',
          start_time: '10:00',
          end_time: '12:00',
          seat_limit: 1,
          venue_id: venueId,
        });

      expect(res.status).toBe(201);
      expect(res.body.event.type).toBe('Workshop');
      expect(res.body.event.metadata.certificateProvided).toBe(true);
      expect(res.body.event.venue_name).toBe('Tech Lab 301');
      eventId = res.body.event.id;
    });

    test('Prevents venue double-booking on overlapping time slots (409 Conflict)', async () => {
      const conflictRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Overlapping Seminar',
          description: 'Should be rejected due to overlapping booking.',
          type: 'Seminar',
          event_date: '2026-12-20',
          start_time: '11:00',
          end_time: '13:00',
          seat_limit: 20,
          venue_id: venueId,
        });

      expect(conflictRes.status).toBe(409);
      expect(conflictRes.body.error).toMatch(/already booked/i);
    });

    test('GET /api/venues/available excludes booked venue during overlapping slot', async () => {
      const busyRes = await request(app).get(
        '/api/venues/available?event_date=2026-12-20&start_time=10:30&end_time=11:30'
      );
      expect(busyRes.status).toBe(200);
      expect(busyRes.body.venues.length).toBe(0);

      const freeRes = await request(app).get(
        '/api/venues/available?event_date=2026-12-20&start_time=14:00&end_time=16:00'
      );
      expect(freeRes.status).toBe(200);
      expect(freeRes.body.venues.length).toBe(1);
    });

    test('Rejects seat_limit exceeding assigned venue capacity (400)', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Oversized Cultural Event',
          description: 'Exceeds venue capacity.',
          type: 'Cultural',
          event_date: '2026-12-21',
          start_time: '18:00',
          end_time: '20:00',
          seat_limit: 500,
          venue_id: venueId,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/exceeds venue/i);
    });

    test('GET /api/events supports filtering by type and search query', async () => {
      const filtered = await request(app).get('/api/events?type=Workshop&search=TDD');
      expect(filtered.status).toBe(200);
      expect(filtered.body.events.length).toBe(1);

      const empty = await request(app).get('/api/events?type=Cultural');
      expect(empty.status).toBe(200);
      expect(empty.body.events.length).toBe(0);
    });

    test('PUT /api/events/:id updates an event and triggers notification', async () => {
      const res = await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ title: 'Node.js TDD Workshop (Updated)' });

      expect(res.status).toBe(200);
      expect(res.body.event.title).toBe('Node.js TDD Workshop (Updated)');
    });
  });

  // -------------------- MODULE 3: EVENT REGISTRATION / RSVP --------------------

  describe('Module 3: Event Registration / RSVP & Seat Limit Enforcement', () => {
    test('Student 1 registers for event, duplicate RSVP returns 409, and Student 2 is blocked by seat limit (400)', async () => {
      const firstRsvp = await request(app)
        .post('/api/rsvps')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ event_id: eventId });
      expect(firstRsvp.status).toBe(201);
      expect(firstRsvp.body.registration.seats_remaining).toBe(0);

      // Duplicate registration
      const dupRsvp = await request(app)
        .post('/api/rsvps')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ event_id: eventId });
      expect(dupRsvp.status).toBe(409);

      // Seat limit check
      const fullRsvp = await request(app)
        .post('/api/rsvps')
        .set('Authorization', `Bearer ${secondStudentToken}`)
        .send({ event_id: eventId });
      expect(fullRsvp.status).toBe(400);
      expect(fullRsvp.body.error).toMatch(/is full/i);
    });

    test('GET /api/rsvps/my and Admin GET /api/rsvps/event/:eventId return registrations', async () => {
      const myRes = await request(app)
        .get('/api/rsvps/my')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(myRes.status).toBe(200);
      expect(myRes.body.registrations.length).toBe(1);

      const attendeesRes = await request(app)
        .get(`/api/rsvps/event/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(attendeesRes.status).toBe(200);
      expect(attendeesRes.body.total_registered).toBe(1);
    });

    test('Cancelling RSVP frees seat so Student 2 can register', async () => {
      const cancelRes = await request(app)
        .delete(`/api/rsvps/${eventId}`)
        .set('Authorization', `Bearer ${studentToken}`);
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.cancelled).toBe(true);

      const secondRsvp = await request(app)
        .post('/api/rsvps')
        .set('Authorization', `Bearer ${secondStudentToken}`)
        .send({ event_id: eventId });
      expect(secondRsvp.status).toBe(201);
    });
  });

  // -------------------- MODULE 5: NOTIFICATIONS & ANNOUNCEMENTS --------------------

  describe('Module 5: Notifications & Announcements', () => {
    test('Observer automatically logged notifications for event create, update, and RSVPs', async () => {
      const res = await request(app).get('/api/notifications');
      expect(res.status).toBe(200);

      const types = res.body.notifications.map((n) => n.type);
      expect(types).toContain('EVENT_CREATED');
      expect(types).toContain('EVENT_UPDATED');
      expect(types).toContain('RSVP_CONFIRMED');
    });

    test('Admin posts an announcement and notifications can be marked as read', async () => {
      const postRes = await request(app)
        .post('/api/notifications')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Welcome Week Announcement',
          message: 'Check out our updated campus events schedule!',
        });
      expect(postRes.status).toBe(201);
      const notifId = postRes.body.notification.id;

      const readOne = await request(app).patch(`/api/notifications/${notifId}/read`);
      expect(readOne.status).toBe(200);
      expect(readOne.body.notification.is_read).toBe(1);

      const readAll = await request(app).patch('/api/notifications/read-all');
      expect(readAll.status).toBe(200);
    });

    test('DELETE /api/events/:id removes event and logs EVENT_DELETED notification', async () => {
      const delRes = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delRes.status).toBe(200);
      expect(delRes.body.deleted).toBe(true);

      const notifRes = await request(app).get('/api/notifications');
      expect(notifRes.body.notifications[0].type).toBe('EVENT_DELETED');
    });
  });
});
