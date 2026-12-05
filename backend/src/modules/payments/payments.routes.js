const router = require('express').Router();
const { payDeposit } = require('./payments.controller');
const { authenticate } = require('../../middlewares/auth');

router.post('/payments/deposit', authenticate, payDeposit);

module.exports = router;
