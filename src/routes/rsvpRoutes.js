const express = require('express');
const rsvpService = require('../services/rsvpService');
const { authenticate, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * @swagger
 * /api/rsvps:
 *   post:
 *     summary: Register (RSVP) the logged-in user for an event (enforces seat limit)
 *     tags: [3. Event Registration / RSVP]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [event_id]
 *             properties:
 *               event_id:
 *                 type: integer
 *                 example: 1
 *     responses:
 *       201:
 *         description: RSVP confirmed
 *       400:
 *         description: Event is full or invalid event_id
 *       404:
 *         description: Event not found
 *       409:
 *         description: User already registered
 */
router.post('/', authenticate, (req, res, next) => {
  try {
    const eventId = Number(req.body.event_id);
    if (!eventId) {
      return res.status(400).json({ error: 'event_id is required.' });
    }
    const registration = rsvpService.registerForEvent(eventId, req.user);
    return res.status(201).json({ registration });
  } catch (err) {
    return next(err);
  }
});

/**
 * @swagger
 * /api/rsvps/my:
 *   get:
 *     summary: View all events the logged-in user has registered for
 *     tags: [3. Event Registration / RSVP]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of user's registrations
 */
router.get('/my', authenticate, (req, res, next) => {
  try {
    const registrations = rsvpService.getUserRegistrations(req.user.id);
    res.json({ registrations });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/rsvps/event/{eventId}:
 *   get:
 *     summary: View all registered attendees for a specific event (Admin only)
 *     tags: [3. Event Registration / RSVP]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: eventId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Attendee list and seat summary
 *       403:
 *         description: Admin role required
 *       404:
 *         description: Event not found
 */
router.get('/event/:eventId', authenticate, requireAdmin, (req, res, next) => {
  try {
    const result = rsvpService.getEventRegistrations(Number(req.params.eventId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/rsvps/{eventId}:
 *   delete:
 *     summary: Cancel the logged-in user's RSVP for an event
 *     tags: [3. Event Registration / RSVP]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: eventId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Registration cancelled
 *       404:
 *         description: Registration not found
 */
router.delete('/:eventId', authenticate, (req, res, next) => {
  try {
    const result = rsvpService.cancelRegistration(Number(req.params.eventId), req.user.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
