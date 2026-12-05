const pool = require('../../config/db');
const redisClient = require('../../config/redis');
const { calculatePricing } = require('../../utils/pricing');
const { canTransition } = require('../../utils/bookingState');
const { createNotification } = require('../../utils/notify');

async function createBooking(req, res) {
  const {
    event_id,
    vendor_id,
    package_id,
    event_date,
    time_slot = 'full_day',
    event_details,
  } = req.body;

  if (!vendor_id) {
    return res.status(400).json({ success: false, message: 'معرف مقدم الخدمة (vendor_id) مطلوب' });
  }

  const client = await pool.connect();
  let lockKey = null;

  try {
    const vendorRes = await client.query(
      `SELECT vp.*, c.booking_mode, c.name_ar AS category_name
       FROM vendor_profiles vp
       JOIN categories c ON c.id = vp.category_id
       WHERE vp.id = $1 AND vp.is_approved = TRUE`,
      [Number(vendor_id)]
    );

    if (vendorRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'مقدم الخدمة غير موجود أو غير معتمد' });
    }

    const vendor = vendorRes.rows[0];
    const mode = vendor.booking_mode;

    if (mode !== 'remote_digital' && !event_date) {
      return res.status(400).json({ success: false, message: 'تاريخ المناسبة (event_date) مطلوب لهذه الخدمة' });
    }

    let selectedPrice = null;
    if (package_id) {
      const pkgRes = await client.query(
        'SELECT * FROM vendor_packages WHERE id = $1 AND vendor_id = $2 AND is_active = TRUE',
        [Number(package_id), vendor.id]
      );
      if (pkgRes.rows.length === 0) {
        return res.status(400).json({ success: false, message: 'الباقة المختارة غير متاحة لهذا المزود' });
      }
      selectedPrice = Number(pkgRes.rows[0].price);
    } else if (mode === 'instant_fixed' && vendor.base_price) {
      selectedPrice = Number(vendor.base_price);
    }

    if (mode === 'instant_fixed' && event_date) {
      lockKey = `lock:booking:${vendor.id}:${event_date}:${time_slot}`;
      const acquired = await redisClient.set(lockKey, '1', { NX: true, EX: 15 });
      if (!acquired) {
        return res.status(409).json({ success: false, message: 'هذا الموعد قيد المعالجة الآن، حاول مرة أخرى' });
      }
    }

    await client.query('BEGIN');

    if (mode !== 'remote_digital' && event_date) {
      const conflictRes = await client.query(
        `SELECT 1 FROM vendor_availability
         WHERE vendor_id = $1
           AND event_date = $2
           AND status IN ('booked', 'blocked')
           AND (time_slot = 'full_day' OR time_slot = $3 OR $3 = 'full_day')
         LIMIT 1`,
        [vendor.id, event_date, time_slot]
      );

      if (conflictRes.rows.length > 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({ success: false, message: 'الموعد المختار غير متاح لدى مقدم الخدمة' });
      }
    }

    let pricing = {
      agreed_price: null,
      deposit_amount: null,
      commission_amount: null,
    };
    let initialStatus = 'pending';

    if (mode === 'instant_fixed' && selectedPrice) {
      pricing = calculatePricing({
        totalAmount: selectedPrice,
        depositPercent: vendor.deposit_percent,
        commissionPercent: vendor.commission_percent,
      });
      initialStatus = 'awaiting_deposit';
    }

    const { rows } = await client.query(
      `INSERT INTO bookings (
         event_id, customer_id, vendor_id, package_id, booking_mode,
         event_date, event_details, quoted_price, agreed_price,
         deposit_amount, commission_amount, status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        event_id || null,
        req.user.id,
        vendor.id,
        package_id || null,
        mode,
        event_date || null,
        event_details || null,
        mode === 'quote_request' ? null : selectedPrice,
        pricing.agreed_price,
        pricing.deposit_amount,
        pricing.commission_amount,
        initialStatus,
      ]
    );

    await client.query('COMMIT');

    await createNotification({
      userId: vendor.user_id,
      title: 'طلب حجز جديد',
      body: `وصلك طلب حجز جديد رقم #${rows[0].id} من عميل.`,
      refType: 'booking',
      refId: rows[0].id,
    });

    return res.status(201).json({
      success: true,
      message:
        mode === 'quote_request'
          ? 'تم إرسال طلب عرض السعر إلى مقدم الخدمة/مدير الأعمال'
          : 'تم إنشاء الحجز بنجاح، بانتظار دفع العربون لتثبيت الموعد',
      data: rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('createBooking error:', err);
    return res.status(500).json({ success: false, message: 'حدث خطأ أثناء إنشاء الحجز' });
  } finally {
    if (lockKey) {
      await redisClient.del(lockKey).catch(() => {});
    }
    client.release();
  }
}

async function sendQuote(req, res) {
  const bookingId = Number(req.params.id);
  const { quoted_price, vendor_note } = req.body;

  if (!bookingId || !quoted_price || Number(quoted_price) <= 0) {
    return res.status(400).json({ success: false, message: 'رقم الحجز والسعر المقترح (quoted_price) مطلوبان' });
  }

  try {
    const { rows } = await pool.query(
      `SELECT b.*, vp.user_id AS vendor_user_id, vp.brand_name, vp.deposit_percent, vp.commission_percent
       FROM bookings b
       JOIN vendor_profiles vp ON vp.id = b.vendor_id
       WHERE b.id = $1`,
      [bookingId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'الطلب غير موجود' });
    }

    const booking = rows[0];
    if (booking.vendor_user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'غير مصرح لك بإرسال عرض سعر لهذا الطلب' });
    }

    if (!canTransition(booking.status, 'quote_sent')) {
      return res.status(400).json({ success: false, message: `لا يمكن إرسال عرض سعر والحالة الحالية: ${booking.status}` });
    }

    const pricing = calculatePricing({
      totalAmount: quoted_price,
      depositPercent: booking.deposit_percent,
      commissionPercent: booking.commission_percent,
    });

    const updatedDetails = vendor_note
      ? `${booking.event_details ? booking.event_details + ' | ' : ''}ملاحظة المزود: ${vendor_note}`
      : booking.event_details;

    const updatedRes = await pool.query(
      `UPDATE bookings
       SET quoted_price = $1,
           agreed_price = $2,
           deposit_amount = $3,
           commission_amount = $4,
           event_details = $5,
           status = 'quote_sent',
           updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [
        Number(quoted_price),
        pricing.agreed_price,
        pricing.deposit_amount,
        pricing.commission_amount,
        updatedDetails,
        bookingId,
      ]
    );

    await createNotification({
      userId: booking.customer_id,
      title: 'عرض سعر جديد',
      body: `أرسل ${booking.brand_name} عرض سعر بقيمة ${quoted_price} ر.ي لطلبك #${bookingId}.`,
      refType: 'booking',
      refId: bookingId,
    });

    return res.status(200).json({
      success: true,
      message: 'تم إرسال عرض السعر للعميل بنجاح',
      data: updatedRes.rows[0],
    });
  } catch (err) {
    console.error('sendQuote error:', err);
    return res.status(500).json({ success: false, message: 'خطأ أثناء إرسال عرض السعر' });
  }
}

async function acceptQuote(req, res) {
  const bookingId = Number(req.params.id);

  try {
    const { rows } = await pool.query('SELECT * FROM bookings WHERE id = $1', [bookingId]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'الطلب غير موجود' });
    }

    const booking = rows[0];
    if (booking.customer_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'هذا الطلب لا يخص حسابك' });
    }

    if (booking.status !== 'quote_sent' || !booking.quoted_price) {
      return res.status(400).json({ success: false, message: 'لا يوجد عرض سعر بانتظار القبول لهذا الطلب' });
    }

    const updated = await pool.query(
      `UPDATE bookings
       SET agreed_price = quoted_price,
           status = 'awaiting_deposit',
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [bookingId]
    );

    return res.status(200).json({
      success: true,
      message: 'تم قبول عرض السعر، يرجى دفع العربون لتثبيت الحجز',
      data: updated.rows[0],
    });
  } catch (err) {
    console.error('acceptQuote error:', err);
    return res.status(500).json({ success: false, message: 'خطأ أثناء قبول عرض السعر' });
  }
}

async function getMyBookings(req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT b.*, vp.brand_name, vp.governorate, vp.district, c.name_ar AS category_name
       FROM bookings b
       JOIN vendor_profiles vp ON vp.id = b.vendor_id
       JOIN categories c ON c.id = vp.category_id
       WHERE b.customer_id = $1
       ORDER BY b.created_at DESC`,
      [req.user.id]
    );

    return res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error('getMyBookings error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في جلب حجوزاتك' });
  }
}

async function getVendorBookings(req, res) {
  try {
    const vpRes = await pool.query('SELECT id FROM vendor_profiles WHERE user_id = $1', [req.user.id]);
    if (vpRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'لا يوجد ملف مقدم خدمة مرتبط بحسابك' });
    }

    const vendorId = vpRes.rows[0].id;
    const { rows } = await pool.query(
      `SELECT b.*, u.full_name AS customer_name, u.phone AS customer_phone
       FROM bookings b
       JOIN users u ON u.id = b.customer_id
       WHERE b.vendor_id = $1
       ORDER BY b.created_at DESC`,
      [vendorId]
    );

    return res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error('getVendorBookings error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في جلب طلبات الحجز' });
  }
}

module.exports = {
  createBooking,
  sendQuote,
  acceptQuote,
  getMyBookings,
  getVendorBookings,
};
