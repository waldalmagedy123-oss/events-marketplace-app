const pool = require('../../config/db');

async function createReview(req, res) {
  const { booking_id, rating, comment } = req.body;
  const numericRating = Number(rating);

  if (!booking_id || !Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    return res.status(400).json({
      success: false,
      message: 'رقم الحجز والتقييم (رقم صحيح بين 1 و 5) مطلوبان',
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const bRes = await client.query(
      'SELECT * FROM bookings WHERE id = $1 AND customer_id = $2',
      [Number(booking_id), req.user.id]
    );

    if (bRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'الحجز غير موجود أو لا يخص حسابك' });
    }

    const booking = bRes.rows[0];
    if (!['confirmed', 'in_progress', 'delivered', 'completed'].includes(booking.status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'يمكن التقييم فقط بعد تثبيت الحجز أو تنفيذ الخدمة',
      });
    }

    const existing = await client.query('SELECT id FROM reviews WHERE booking_id = $1', [booking.id]);
    if (existing.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ success: false, message: 'تم تسجيل تقييم لهذا الحجز مسبقاً' });
    }

    const reviewRes = await client.query(
      `INSERT INTO reviews (booking_id, customer_id, vendor_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [booking.id, req.user.id, booking.vendor_id, numericRating, comment ? comment.trim() : null]
    );

    const statsRes = await client.query(
      `SELECT COUNT(*)::int AS cnt, COALESCE(ROUND(AVG(rating)::numeric, 2), 0) AS avg_rating
       FROM reviews
       WHERE vendor_id = $1`,
      [booking.vendor_id]
    );

    await client.query(
      `UPDATE vendor_profiles
       SET rating_avg = $1, rating_count = $2
       WHERE id = $3`,
      [statsRes.rows[0].avg_rating, statsRes.rows[0].cnt, booking.vendor_id]
    );

    await client.query('COMMIT');

    return res.status(201).json({
      success: true,
      message: 'تم حفظ تقييمك وتحديث تقييم مقدم الخدمة بنجاح',
      data: {
        review: reviewRes.rows[0],
        vendor_stats: statsRes.rows[0],
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('createReview error:', err);
    return res.status(500).json({ success: false, message: 'حدث خطأ أثناء حفظ التقييم' });
  } finally {
    client.release();
  }
}

module.exports = { createReview };
