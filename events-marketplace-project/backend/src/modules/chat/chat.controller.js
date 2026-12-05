const pool = require('../../config/db');
const { createNotification } = require('../../utils/notify');

async function authorizeBookingAccess(bookingId, userId, role) {
  const { rows } = await pool.query(
    `SELECT b.id, b.customer_id, vp.user_id AS vendor_user_id
     FROM bookings b
     JOIN vendor_profiles vp ON vp.id = b.vendor_id
     WHERE b.id = $1`,
    [bookingId]
  );

  if (rows.length === 0) {
    return { allowed: false, status: 404, message: 'الحجز غير موجود' };
  }

  const b = rows[0];
  const isParticipant = b.customer_id === userId || b.vendor_user_id === userId || role === 'admin';
  if (!isParticipant) {
    return { allowed: false, status: 403, message: 'غير مصرح لك بالوصول إلى محادثة هذا الحجز' };
  }

  return { allowed: true, booking: b };
}

async function getBookingMessages(req, res) {
  const bookingId = Number(req.params.bookingId);
  const afterId = Number(req.query.after_id || 0);

  if (!bookingId) {
    return res.status(400).json({ success: false, message: 'معرف الحجز غير صالح' });
  }

  try {
    const auth = await authorizeBookingAccess(bookingId, req.user.id, req.user.role);
    if (!auth.allowed) {
      return res.status(auth.status).json({ success: false, message: auth.message });
    }

    const { rows } = await pool.query(
      `SELECT m.id, m.booking_id, m.sender_id, u.full_name AS sender_name, u.role AS sender_role,
              m.body, m.attachment_url, m.sent_at
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.booking_id = $1 AND m.id > $2
       ORDER BY m.id ASC`,
      [bookingId, afterId]
    );

    return res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error('getBookingMessages error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في جلب الرسائل' });
  }
}

async function sendBookingMessage(req, res) {
  const bookingId = Number(req.params.bookingId);
  const { body, attachment_url } = req.body;

  if (!bookingId) {
    return res.status(400).json({ success: false, message: 'معرف الحجز غير صالح' });
  }

  const cleanBody = body ? String(body).trim() : '';
  const cleanAttachment = attachment_url ? String(attachment_url).trim() : '';

  if (!cleanBody && !cleanAttachment) {
    return res.status(400).json({ success: false, message: 'يجب إرسال نص رسالة أو رابط مرفق' });
  }

  try {
    const auth = await authorizeBookingAccess(bookingId, req.user.id, req.user.role);
    if (!auth.allowed) {
      return res.status(auth.status).json({ success: false, message: auth.message });
    }

    const { rows } = await pool.query(
      `INSERT INTO messages (booking_id, sender_id, body, attachment_url)
       VALUES ($1, $2, $3, $4)
       RETURNING id, booking_id, sender_id, body, attachment_url, sent_at`,
      [bookingId, req.user.id, cleanBody || null, cleanAttachment || null]
    );

    const recipientId = req.user.id === auth.booking.customer_id
      ? auth.booking.vendor_user_id
      : auth.booking.customer_id;

    await createNotification({
      userId: recipientId,
      title: 'رسالة جديدة',
      body: `لديك رسالة جديدة في محادثة الحجز #${bookingId}.`,
      refType: 'message',
      refId: bookingId,
    });

    return res.status(201).json({
      success: true,
      message: 'تم إرسال الرسالة بنجاح',
      data: rows[0],
    });
  } catch (err) {
    console.error('sendBookingMessage error:', err);
    return res.status(500).json({ success: false, message: 'خطأ أثناء إرسال الرسالة' });
  }
}

module.exports = { getBookingMessages, sendBookingMessage };
