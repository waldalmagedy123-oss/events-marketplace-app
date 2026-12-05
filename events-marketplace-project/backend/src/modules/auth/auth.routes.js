const router = require('express').Router();
const { register, login, me } = require('./auth.controller');
const { authenticate } = require('../../middlewares/auth');

router.post('/register', register);
router.post('/login', login);
router.get('/me', authenticate, me);

module.exports = router;
