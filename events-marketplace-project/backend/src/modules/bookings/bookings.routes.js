const router = require('express').Router();
const {
  createBooking,
  sendQuote,
  acceptQuote,
  getMyBookings,
  getVendorBookings,
} = require('./bookings.controller');
const { authenticate } = require('../../middlewares/auth');

router.post('/bookings', authenticate, createBooking);
router.get('/bookings/my', authenticate, getMyBookings);
router.get('/bookings/vendor', authenticate, getVendorBookings);
router.patch('/bookings/:id/quote', authenticate, sendQuote);
router.post('/bookings/:id/accept-quote', authenticate, acceptQuote);

module.exports = router;
