# Campus Event Manager

A clean, modular full-stack web application built with **Node.js**, **Express**, **SQLite (`better-sqlite3`)**, and a **Vanilla HTML/CSS/JS** frontend. Designed to demonstrate five complete functional modules, three Gang-of-Four design patterns across two categories, Swagger/OpenAPI documentation, automated testing (Jest, Supertest, Mocks, Coverage, Selenium WebDriver), and GitHub Actions CI/CD.

---

## Project Structure

```text
.
├── .github/workflows/ci.yml        # GitHub Actions CI pipeline (push/PR to main)
├── public/                         # Vanilla HTML/CSS/JS frontend
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── src/
│   ├── app.js                      # Express app setup, routes, static files, Swagger UI
│   ├── server.js                   # HTTP server entry point & initial DB seeding
│   ├── config/swagger.js           # OpenAPI 3.0 specification generator
│   ├── middleware/authMiddleware.js# JWT authentication & Admin role authorization
│   ├── patterns/                   # 3 Design Patterns (Creational + Behavioral)
│   │   ├── dbSingleton.js          # Singleton Pattern (SQLite connection manager)
│   │   ├── eventFactory.js         # Factory Pattern (Workshop, Seminar, Cultural)
│   │   └── notificationObserver.js # Observer Pattern (EventNotifier + DB/Console observers)
│   ├── routes/                     # Express routers with Swagger JSDoc annotations
│   ├── services/                   # Business logic for all 5 functional modules
│   └── utils/httpError.js          # HTTP-aware domain error class
├── tests/
│   ├── patterns.test.js            # Unit tests for Singleton, Factory, and Observer
│   ├── services.mock.test.js       # Isolated unit tests using jest.mock() & jest.fn()
│   ├── api.test.js                 # Supertest API tests across all 5 modules & Swagger
│   └── selenium.test.js            # Selenium WebDriver E2E browser test
├── jest.config.js
└── package.json
```

---

## Setup & Running Locally

### Prerequisites
- **Node.js** v18+ (tested on v22)
- **npm** v9+
- **Google Chrome** (only required if running the Selenium E2E test)

### Installation & Start
```bash
npm install
npm start
```

Once running:
- **Web App:** `http://localhost:3000`
- **Swagger / OpenAPI Docs:** `http://localhost:3000/api-docs`
- **Raw OpenAPI JSON:** `http://localhost:3000/api-docs.json`

### Demo Accounts (Auto-Seeded on First Run)
| Role    | Email                | Password      |
|---------|----------------------|---------------|
| Admin   | `admin@campus.edu`   | `password123` |
| Student | `student@campus.edu` | `password123` |

---

## Five Functional Modules

1. **Module 1 — User Authentication (`/api/auth`)**
   - Register and log in as either **Student** or **Admin** with `bcryptjs` password hashing and **JWT** Bearer tokens (`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`).
2. **Module 2 — Event Management (`/api/events`)**
   - Full CRUD (`GET`, `POST`, `PUT`, `DELETE`) for campus events with type filtering (`Workshop`, `Seminar`, `Cultural`) and keyword search. Admin-only write access.
3. **Module 3 — Event Registration / RSVP (`/api/rsvps`)**
   - Students register for events (`POST /api/rsvps`), view their registrations (`GET /api/rsvps/my`), and cancel RSVPs (`DELETE /api/rsvps/:eventId`). Automatically enforces **seat limits** and prevents duplicate registrations. Admins can view attendee rosters (`GET /api/rsvps/event/:eventId`).
4. **Module 4 — Venue & Resource Management (`/api/venues`)**
   - Manage campus venues, capacities, and resources (`GET`, `POST`, `PUT`, `DELETE`).
   - Prevents **venue double-booking** by detecting overlapping `[start_time, end_time)` windows on the same date (`409 Conflict`), enforces `seat_limit <= venue.capacity`, and offers a real-time slot checker (`GET /api/venues/available`).
5. **Module 5 — Notifications & Announcements (`/api/notifications`)**
   - Automatically logs notifications whenever an event is created, updated, deleted, or RSVP'd via the Observer Pattern. Admins can also broadcast manual announcements (`POST /api/notifications`), and users can mark notifications as read.

---

## Three Design Patterns (`/src/patterns/`)

| Pattern | Category | File | Role in Campus Event Manager |
| :--- | :--- | :--- | :--- |
| **Singleton** | Creational | `src/patterns/dbSingleton.js` | `DatabaseSingleton` guarantees a single shared SQLite connection instance across the app, initializes all 5 module tables, and supports `:memory:` isolation for tests. |
| **Factory** | Creational | `src/patterns/eventFactory.js` | `EventFactory.createEvent(type, data)` instantiates `WorkshopEvent`, `SeminarEvent`, or `CulturalEvent`, attaching type-specific defaults (recommended resources, seat caps, certificate/Q&A/stage metadata) without coupling `eventService` to concrete classes. |
| **Observer** | Behavioral | `src/patterns/notificationObserver.js` | `EventNotifier` (Subject) broadcasts event lifecycle payloads (`EVENT_CREATED`, `EVENT_UPDATED`, `EVENT_DELETED`, `RSVP_CONFIRMED`, `ANNOUNCEMENT`) to subscribed observers (`DatabaseNotificationObserver` and `ConsoleLogObserver`). |

---

## Swagger / OpenAPI Documentation

Interactive API documentation is generated automatically from JSDoc comments in `src/routes/*.js` using `swagger-jsdoc` and served via `swagger-ui-express`.

- Open **`http://localhost:3000/api-docs`** in your browser.
- Click **Authorize** and paste your JWT token (from `/api/auth/login`) to test Admin and Student endpoints directly in the browser.

---

## Software Testing

### 1. Run Jest Unit, Mock & Supertest API Tests with Coverage
```bash
npm test
```
This runs `jest --coverage --runInBand` across:
- **`tests/patterns.test.js`** — Verifies Singleton identity, Factory event creation/validation, and Observer subscribe/unsubscribe/notify flows.
- **`tests/services.mock.test.js`** — Uses `jest.mock()` and `jest.fn()` to completely isolate the SQLite database and notification service so business logic is verified without real DB I/O.
- **`tests/api.test.js`** — End-to-end REST API tests via **Supertest** covering all 5 modules, role-based access control, venue double-booking prevention, seat limits, notifications, and Swagger endpoints.

### 2. Run Selenium WebDriver Browser Test
```bash
npm run test:selenium
```
Runs `tests/selenium.test.js` in headless Chrome: starts the server on an ephemeral port with seeded data, opens the app, asserts the page `<title>` is `"Campus Event Manager"`, waits for campus events to load dynamically from `/api/events`, and verifies event type filtering.

---

## CI/CD (GitHub Actions)

`.github/workflows/ci.yml` automatically triggers on every **push** and **pull request** to `main`:
1. Checks out the repository
2. Sets up Node.js 22 with npm caching
3. Installs dependencies (`npm ci`)
4. Runs `npm test` (Jest unit, mock, and Supertest API tests with coverage)
Minor UI note
