const express = require('express');
const notificationService = require('../services/notificationService');
const { authenticate, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * @swagger
 * /api/notifications:
 *   get:
 *     summary: List recent campus event notifications and announcements
 *     tags: [5. Notifications & Announcements]
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 50
 *     responses:
 *       200:
 *         description: List of notifications
 */
router.get('/', (req, res, next) => {
  try {
    const notifications = notificationService.listNotifications({
      limit: req.query.limit,
    });
    res.json({ notifications });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/notifications:
 *   post:
 *     summary: Publish a manual campus announcement via Observer Pattern (Admin only)
 *     tags: [5. Notifications & Announcements]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title, message]
 *             properties:
 *               title:
 *                 type: string
 *                 example: Auditorium Entry Opens 30 Mins Early
 *               message:
 *                 type: string
 *                 example: Please bring your student ID card for check-in.
 *               event_id:
 *                 type: integer
 *     responses:
 *       201:
 *         description: Announcement published
 *       403:
 *         description: Admin role required
 */
router.post('/', authenticate, requireAdmin, (req, res, next) => {
  try {
    const notification = notificationService.createAnnouncement(req.body);
    res.status(201).json({ notification });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/notifications/read-all:
 *   patch:
 *     summary: Mark all notifications as read
 *     tags: [5. Notifications & Announcements]
 *     responses:
 *       200:
 *         description: All unread notifications marked as read
 */
router.patch('/read-all', (req, res, next) => {
  try {
    const result = notificationService.markAllAsRead();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/notifications/{id}/read:
 *   patch:
 *     summary: Mark a single notification as read
 *     tags: [5. Notifications & Announcements]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Notification marked as read
 *       404:
 *         description: Notification not found
 */
router.patch('/:id/read', (req, res, next) => {
  try {
    const notification = notificationService.markAsRead(Number(req.params.id));
    res.json({ notification });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
