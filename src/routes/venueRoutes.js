const express = require('express');
const venueService = require('../services/venueService');
const { authenticate, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * @swagger
 * /api/venues:
 *   get:
 *     summary: List all campus venues and their available resources
 *     tags: [4. Venue & Resource Management]
 *     responses:
 *       200:
 *         description: List of venues
 */
router.get('/', (req, res, next) => {
  try {
    const venues = venueService.listVenues();
    res.json({ venues });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/venues/available:
 *   get:
 *     summary: Check which venues are free for a specific date and time slot (prevents double-booking)
 *     tags: [4. Venue & Resource Management]
 *     parameters:
 *       - in: query
 *         name: event_date
 *         required: true
 *         schema:
 *           type: string
 *           example: "2026-12-15"
 *       - in: query
 *         name: start_time
 *         required: true
 *         schema:
 *           type: string
 *           example: "10:00"
 *       - in: query
 *         name: end_time
 *         required: true
 *         schema:
 *           type: string
 *           example: "12:00"
 *     responses:
 *       200:
 *         description: List of available venues for the time slot
 *       400:
 *         description: Missing or invalid date/time parameters
 */
router.get('/available', (req, res, next) => {
  try {
    const venues = venueService.getAvailableVenues({
      event_date: req.query.event_date,
      start_time: req.query.start_time,
      end_time: req.query.end_time,
    });
    res.json({ venues });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/venues:
 *   post:
 *     summary: Create a new campus venue with capacity and resources (Admin only)
 *     tags: [4. Venue & Resource Management]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, location, capacity]
 *             properties:
 *               name:
 *                 type: string
 *                 example: Robotics Studio 204
 *               location:
 *                 type: string
 *                 example: Engineering Annex, 2nd Floor
 *               capacity:
 *                 type: integer
 *                 example: 50
 *               resources:
 *                 type: string
 *                 example: 3D Printers, Projector, Workbench Tables
 *     responses:
 *       201:
 *         description: Venue created
 *       403:
 *         description: Admin role required
 *       409:
 *         description: Venue name already exists
 */
router.post('/', authenticate, requireAdmin, (req, res, next) => {
  try {
    const venue = venueService.createVenue(req.body);
    res.status(201).json({ venue });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/venues/{id}:
 *   put:
 *     summary: Update a venue's details or resources (Admin only)
 *     tags: [4. Venue & Resource Management]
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
 *               name:
 *                 type: string
 *               location:
 *                 type: string
 *               capacity:
 *                 type: integer
 *               resources:
 *                 type: string
 *     responses:
 *       200:
 *         description: Venue updated
 *       404:
 *         description: Venue not found
 */
router.put('/:id', authenticate, requireAdmin, (req, res, next) => {
  try {
    const venue = venueService.updateVenue(Number(req.params.id), req.body);
    res.json({ venue });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/venues/{id}:
 *   delete:
 *     summary: Delete a venue (Admin only)
 *     tags: [4. Venue & Resource Management]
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
 *         description: Venue deleted
 *       404:
 *         description: Venue not found
 */
router.delete('/:id', authenticate, requireAdmin, (req, res, next) => {
  try {
    const result = venueService.deleteVenue(Number(req.params.id));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
