const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

const pool = require('./config/db');
const authRoutes = require('./modules/auth/auth.routes');
const vendorRoutes = require('./modules/vendors/vendors.routes');
const bookingRoutes = require('./modules/bookings/bookings.routes');
const paymentRoutes = require('./modules/payments/payments.routes');
const eventRoutes = require('./modules/events/events.routes');
const reviewRoutes = require('./modules/reviews/reviews.routes');
const adminRoutes = require('./modules/admin/admin.routes');
const chatRoutes = require('./modules/chat/chat.routes');
const notificationRoutes = require('./modules/notifications/notifications.routes');

const app = express();

app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.json({ limit: '5mb' }));

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.status(200).json({ status: 'ok', db: 'connected' });
  } catch (err) {
    return res.status(500).json({ status: 'error', db: 'disconnected' });
  }
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1', vendorRoutes);
app.use('/api/v1', bookingRoutes);
app.use('/api/v1', paymentRoutes);
app.use('/api/v1', eventRoutes);
app.use('/api/v1', reviewRoutes);
app.use('/api/v1', adminRoutes);
app.use('/api/v1', chatRoutes);
app.use('/api/v1', notificationRoutes);

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
