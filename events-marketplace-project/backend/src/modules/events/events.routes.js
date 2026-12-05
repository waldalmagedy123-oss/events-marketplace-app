const router = require('express').Router();
const { createEvent, getMyEvents, attachBookingToEvent } = require('./events.controller');
const { authenticate } = require('../../middlewares/auth');

router.post('/events', authenticate, createEvent);
router.get('/events/my', authenticate, getMyEvents);
router.patch('/events/:eventId/attach-booking', authenticate, attachBookingToEvent);

module.exports = router;
