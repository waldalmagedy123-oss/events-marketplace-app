const router = require('express').Router();
const { getMyNotifications, markAsRead } = require('./notifications.controller');
const { authenticate } = require('../../middlewares/auth');

router.get('/notifications', authenticate, getMyNotifications);
router.patch('/notifications/:id/read', authenticate, markAsRead);

module.exports = router;
