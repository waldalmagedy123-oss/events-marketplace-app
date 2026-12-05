const pool = require('../../config/db');

async function createEvent(req, res) {
  const {
    event_title,
    event_type = 'مناسبة',
    event_date,
    governorate = 'إب',
    district,
    venue_address,
    guest_count,
  } = req.body;

  if (!event_title || !event_date || !governorate) {
    return res.status(400).json({
      success: false,
      message: 'عنوان المناسبة وتاريخها والمحافظة مطلوبة',
    });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO events (
         customer_id, event_title, event_type, event_date,
         governorate, district, venue_address, guest_count, status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
       RETURNING *`,
      [
        req.user.id,
        event_title.trim(),
        event_type.trim(),
        event_date,
        governorate.trim(),
        district ? district.trim() : null,
        venue_address || null,
        guest_count ? Number(guest_count) : null,
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'تم إنشاء المناسبة بنجاح، يمكنك الآن إضافة الخدمات إليها',
      data: rows[0],
    });
  } catch (err) {
    console.error('createEvent error:', err);
    return res.status(500).json({ success: false, message: 'خطأ أثناء إنشاء المناسبة' });
  }
}

async function getMyEvents(req, res) {
  try {
    const eventsRes = await pool.query(
      `SELECT * FROM events
       WHERE customer_id = $1
       ORDER BY event_date ASC, created_at DESC`,
      [req.user.id]
    );

    const events = eventsRes.rows;
    if (events.length === 0) {
      return res.status(200).json({ success: true, data: [] });
    }

    const eventIds = events.map((e) => e.id);
    const bookingsRes = await pool.query(
      `SELECT b.*, vp.brand_name, vp.governorate AS vendor_governorate, c.name_ar AS category_name
       FROM bookings b
       JOIN vendor_profiles vp ON vp.id = b.vendor_id
       JOIN categories c ON c.id = vp.category_id
       WHERE b.event_id = ANY($1::bigint[]) AND b.customer_id = $2
       ORDER BY b.created_at ASC`,
      [eventIds, req.user.id]
    );

    const grouped = new Map();
    for (const b of bookingsRes.rows) {
      if (!grouped.has(b.event_id)) grouped.set(b.event_id, []);
      grouped.get(b.event_id).push(b);
    }

    const enriched = events.map((ev) => {
      const items = grouped.get(ev.id) || [];
      let totalAgreed = 0;
      let totalDeposit = 0;
      for (const item of items) {
        if (item.status !== 'cancelled') {
          totalAgreed += Number(item.agreed_price || item.quoted_price || 0);
          totalDeposit += Number(item.deposit_amount || 0);
        }
      }
      return {
        ...ev,
        items_count: items.length,
        total_estimated_or_agreed: Number(totalAgreed.toFixed(2)),
        total_deposit: Number(totalDeposit.toFixed(2)),
        bookings: items,
      };
    });

    return res.status(200).json({ success: true, data: enriched });
  } catch (err) {
    console.error('getMyEvents error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في جلب المناسبات' });
  }
}

async function attachBookingToEvent(req, res) {
  const eventId = Number(req.params.eventId);
  const { booking_id } = req.body;

  if (!eventId || !booking_id) {
    return res.status(400).json({ success: false, message: 'معرف المناسبة ورقم الحجز مطلوبان' });
  }

  try {
    const evRes = await pool.query(
      'SELECT id FROM events WHERE id = $1 AND customer_id = $2',
      [eventId, req.user.id]
    );
    if (evRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'المناسبة غير موجودة' });
    }

    const upd = await pool.query(
      `UPDATE bookings
       SET event_id = $1, updated_at = NOW()
       WHERE id = $2 AND customer_id = $3
       RETURNING *`,
      [eventId, Number(booking_id), req.user.id]
    );

    if (upd.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'الحجز غير موجود أو لا يخص حسابك' });
    }

    return res.status(200).json({
      success: true,
      message: 'تم ربط الحجز بالمناسبة بنجاح',
      data: upd.rows[0],
    });
  } catch (err) {
    console.error('attachBookingToEvent error:', err);
    return res.status(500).json({ success: false, message: 'خطأ أثناء ربط الحجز بالمناسبة' });
  }
}

module.exports = { createEvent, getMyEvents, attachBookingToEvent };
