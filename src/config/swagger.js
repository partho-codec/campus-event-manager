const path = require('path');
const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Campus Event Manager API',
      version: '1.0.0',
      description:
        'REST API documentation for Campus Event Manager — covering Authentication, Event Management, RSVP/Seat Limits, Venue & Resource Double-Booking Prevention, and Notifications & Announcements.',
    },
    servers: [
      {
        url: '/',
        description: 'Current server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Paste the JWT token returned by /api/auth/login or /api/auth/register',
        },
      },
    },
    tags: [
      { name: '1. Authentication', description: 'Student & Admin Registration and Login' },
      { name: '2. Event Management', description: 'CRUD operations powered by EventFactory' },
      { name: '3. Event Registration / RSVP', description: 'Student RSVP with seat limit checks' },
      {
        name: '4. Venue & Resource Management',
        description: 'Venue management and double-booking conflict prevention',
      },
      {
        name: '5. Notifications & Announcements',
        description: 'Observer-driven event notifications and announcements',
      },
    ],
  },
  apis: [
    path.join(__dirname, '..', 'routes', 'authRoutes.js').replace(/\\/g, '/'),
    path.join(__dirname, '..', 'routes', 'eventRoutes.js').replace(/\\/g, '/'),
    path.join(__dirname, '..', 'routes', 'rsvpRoutes.js').replace(/\\/g, '/'),
    path.join(__dirname, '..', 'routes', 'venueRoutes.js').replace(/\\/g, '/'),
    path.join(__dirname, '..', 'routes', 'notificationRoutes.js').replace(/\\/g, '/'),
  ],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
