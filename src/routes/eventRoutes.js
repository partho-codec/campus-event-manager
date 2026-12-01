const express = require('express');
const eventService = require('../services/eventService');
const { authenticate, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * @swagger
 * /api/events:
 *   get:
 *     summary: List all campus events (with optional type/search filters)
 *     tags: [2. Event Management]
 *     parameters:
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *           enum: [Workshop, Seminar, Cultural]
 *         description: Filter by event type
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search keyword in title or description
 *     responses:
 *       200:
 *         description: List of campus events
 */
router.get('/', (req, res, next) => {
  try {
    const events = eventService.listEvents({
      type: req.query.type,
      search: req.query.search,
    });
    res.json({ events });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/events/{id}:
 *   get:
 *     summary: Get full details of a single event
 *     tags: [2. Event Management]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Event details
 *       404:
 *         description: Event not found
 */
router.get('/:id', (req, res, next) => {
  try {
    const event = eventService.getEventById(Number(req.params.id));
    res.json({ event });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/events:
 *   post:
 *     summary: Create a new campus event (Admin only, uses EventFactory & checks venue conflicts)
 *     tags: [2. Event Management]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title, description, type, event_date, start_time, end_time]
 *             properties:
 *               title:
 *                 type: string
 *                 example: Cloud Computing Hands-On Lab
 *               description:
 *                 type: string
 *                 example: Deploy containerized microservices step-by-step.
 *               type:
 *                 type: string
 *                 enum: [Workshop, Seminar, Cultural]
 *                 example: Workshop
 *               event_date:
 *                 type: string
 *                 example: "2026-12-20"
 *               start_time:
 *                 type: string
 *                 example: "10:00"
 *               end_time:
 *                 type: string
 *                 example: "12:00"
 *               seat_limit:
 *                 type: integer
 *                 example: 30
 *               venue_id:
 *                 type: integer
 *                 example: 1
 *     responses:
 *       201:
 *         description: Event created and notification broadcasted
 *       400:
 *         description: Validation error or seat limit exceeds venue capacity
 *       403:
 *         description: Admin role required
 *       409:
 *         description: Venue double-booking conflict
 */
router.post('/', authenticate, requireAdmin, (req, res, next) => {
  try {
    const event = eventService.createEvent(req.body, req.user.id);
    res.status(201).json({ event });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/events/{id}:
 *   put:
 *     summary: Update an existing event (Admin only)
 *     tags: [2. Event Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               type:
 *                 type: string
 *                 enum: [Workshop, Seminar, Cultural]
 *               event_date:
 *                 type: string
 *               start_time:
 *                 type: string
 *               end_time:
 *                 type: string
 *               seat_limit:
 *                 type: integer
 *               venue_id:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Event updated and notification broadcasted
 *       404:
 *         description: Event not found
 *       409:
 *         description: Venue double-booking conflict
 */
router.put('/:id', authenticate, requireAdmin, (req, res, next) => {
  try {
    const event = eventService.updateEvent(Number(req.params.id), req.body);
    res.json({ event });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/events/{id}:
 *   delete:
 *     summary: Delete an event (Admin only)
 *     tags: [2. Event Management]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Event deleted
 *       404:
 *         description: Event not found
 */
router.delete('/:id', authenticate, requireAdmin, (req, res, next) => {
  try {
    const result = eventService.deleteEvent(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
