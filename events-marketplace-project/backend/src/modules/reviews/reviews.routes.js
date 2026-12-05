const router = require('express').Router();
const { createReview } = require('./reviews.controller');
const { authenticate } = require('../../middlewares/auth');

router.post('/reviews', authenticate, createReview);

module.exports = router;
