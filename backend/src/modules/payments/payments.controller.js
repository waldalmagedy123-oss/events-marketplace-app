const pool = require('../../config/db');
const redisClient = require('../../config/redis');
const { createNotification } = require('../../utils/notify');

async function payDeposit(req, res) {
  const { booking_id, amount, payment_method = 'karimi', gateway_ref } = req.body;

  if (!booking_id || !amount || Number(amount) <= 0) {
    return res.status(400).json({ success: false, message: 'رقم الحجز ومبلغ العربون مطلوبان' });
  }

  const client = await pool.connect();
  let lockKey = null;

  try {
    const bRes = await client.query(
      `SELECT b.*, vp.user_id AS vendor_user_id
       FROM bookings b
       JOIN vendor_profiles vp ON vp.id = b.vendor_id
       WHERE b.id = $1`,
      [Number(booking_id)]
    );
    if (bRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'الحجز غير موجود' });
    }

    const booking = bRes.rows[0];
    if (booking.customer_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'غير مصرح لك بالدفع لهذا الحجز' });
    }

    if (booking.status !== 'awaiting_deposit') {
      return res.status(400).json({ success: false, message: `الحجز ليس في مرحلة انتظار العربون (${booking.status})` });
    }

    const expectedDeposit = Number(booking.deposit_amount || 0);
    if (expectedDeposit > 0 && Number(amount) < expectedDeposit) {
      return res.status(400).json({
        success: false,
        message: `مبلغ العربون أقل من المطلوب (${expectedDeposit})`,
      });
    }

    if (booking.booking_mode !== 'remote_digital' && booking.event_date) {
      lockKey = `lock:confirm:${booking.vendor_id}:${booking.event_date}`;
      const acquired = await redisClient.set(lockKey, '1', { NX: true, EX: 15 });
      if (!acquired) {
        return res.status(409).json({ success: false, message: 'جاري تثبيت الموعد، يرجى المحاولة بعد قليل' });
      }
    }

    await client.query('BEGIN');

    if (booking.booking_mode !== 'remote_digital' && booking.event_date) {
      const conflictRes = await client.query(
        `SELECT 1 FROM vendor_availability
         WHERE vendor_id = $1 AND event_date = $2 AND status = 'booked'
         LIMIT 1`,
        [booking.vendor_id, booking.event_date]
      );

      if (conflictRes.rows.length > 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({ success: false, message: 'عذراً، تم حجز هذا التاريخ من قبل عميل آخر' });
      }

      await client.query(
        `INSERT INTO vendor_availability (vendor_id, event_date, time_slot, status, note)
         VALUES ($1, $2, 'full_day', 'booked', $3)
         ON CONFLICT (vendor_id, event_date, time_slot) DO UPDATE SET
           status = 'booked',
           note = EXCLUDED.note`,
        [booking.vendor_id, booking.event_date, `حجز رقم #${booking.id}`]
      );
    }

    const paymentRes = await client.query(
      `INSERT INTO payments (booking_id, payer_id, amount, payment_method, gateway_ref, escrow_status)
       VALUES ($1, $2, $3, $4, $5, 'held')
       RETURNING *`,
      [
        booking.id,
        req.user.id,
        Number(amount),
        payment_method,
        gateway_ref || `REF-${Date.now()}-${booking.id}`,
      ]
    );

    const updatedBookingRes = await client.query(
      `UPDATE bookings
       SET status = 'confirmed', updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [booking.id]
    );

    await client.query('COMMIT');

    await createNotification({
      userId: booking.vendor_user_id,
      title: 'تم تأكيد الحجز ودفع العربون',
      body: `تم تثبيت الحجز #${booking.id} وإيداع العربون بقيمة ${amount} ر.ي.`,
      refType: 'payment',
      refId: booking.id,
    });

    return res.status(200).json({
      success: true,
      message: 'تم تأكيد دفع العربون وتثبيت الحجز بنجاح',
      data: {
        payment: paymentRes.rows[0],
        booking: updatedBookingRes.rows[0],
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('payDeposit error:', err);
    return res.status(500).json({ success: false, message: 'حدث خطأ أثناء تأكيد الدفع' });
  } finally {
    if (lockKey) {
      await redisClient.del(lockKey).catch(() => {});
    }
    client.release();
  }
}

module.exports = { payDeposit };
