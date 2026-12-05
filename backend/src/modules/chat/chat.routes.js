const router = require('express').Router();
const { getBookingMessages, sendBookingMessage } = require('./chat.controller');
const { authenticate } = require('../../middlewares/auth');

router.get('/bookings/:bookingId/messages', authenticate, getBookingMessages);
router.post('/bookings/:bookingId/messages', authenticate, sendBookingMessage);

module.exports = router;
