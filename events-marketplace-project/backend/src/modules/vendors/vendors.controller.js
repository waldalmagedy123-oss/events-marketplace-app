const pool = require('../../config/db');
const redisClient = require('../../config/redis');

async function getCategories(req, res) {
  try {
    const { rows } = await pool.query('SELECT * FROM categories ORDER BY sort_order ASC, id ASC');
    return res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error('getCategories error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في جلب الفئات' });
  }
}

async function upsertVendorProfile(req, res) {
  const {
    category_id,
    brand_name,
    bio,
    governorate,
    district,
    address_details,
    capacity_min,
    capacity_max,
    base_price,
    deposit_percent = 30,
  } = req.body;

  if (!category_id || !brand_name || !governorate) {
    return res.status(400).json({ success: false, message: 'الفئة والاسم التجاري/الفني والمحافظة مطلوبة' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query("UPDATE users SET role = 'vendor' WHERE id = $1 AND role = 'customer'", [req.user.id]);

    const { rows } = await client.query(
      `INSERT INTO vendor_profiles (
         user_id, category_id, brand_name, bio, governorate, district,
         address_details, capacity_min, capacity_max, base_price, deposit_percent
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (user_id) DO UPDATE SET
         category_id = EXCLUDED.category_id,
         brand_name = EXCLUDED.brand_name,
         bio = EXCLUDED.bio,
         governorate = EXCLUDED.governorate,
         district = EXCLUDED.district,
         address_details = EXCLUDED.address_details,
         capacity_min = EXCLUDED.capacity_min,
         capacity_max = EXCLUDED.capacity_max,
         base_price = EXCLUDED.base_price,
         deposit_percent = EXCLUDED.deposit_percent
       RETURNING *`,
      [
        req.user.id,
        category_id,
        brand_name.trim(),
        bio || null,
        governorate.trim(),
        district ? district.trim() : null,
        address_details || null,
        capacity_min || null,
        capacity_max || null,
        base_price || null,
        deposit_percent,
      ]
    );

    await client.query('COMMIT');
    return res.status(200).json({
      success: true,
      message: 'تم حفظ ملف مقدم الخدمة بنجاح (بانتظار الاعتماد/التوثيق)',
      data: rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('upsertVendorProfile error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في حفظ ملف مقدم الخدمة' });
  } finally {
    client.release();
  }
}

async function searchVendors(req, res) {
  const {
    category_id,
    governorate,
    district,
    q,
    min_price,
    max_price,
    capacity,
    date,
    time_slot,
    page = 1,
    limit = 20,
  } = req.query;

  const conditions = ['vp.is_approved = TRUE', 'u.is_active = TRUE'];
  const params = [];
  let idx = 1;

  if (category_id) {
    conditions.push(`vp.category_id = $${idx++}`);
    params.push(Number(category_id));
  }
  if (governorate) {
    conditions.push(`vp.governorate = $${idx++}`);
    params.push(governorate.trim());
  }
  if (district) {
    conditions.push(`vp.district = $${idx++}`);
    params.push(district.trim());
  }
  if (q) {
    conditions.push(`(vp.brand_name ILIKE $${idx} OR vp.bio ILIKE $${idx})`);
    params.push(`%${q.trim()}%`);
    idx++;
  }
  if (min_price) {
    conditions.push(`vp.base_price >= $${idx++}`);
    params.push(Number(min_price));
  }
  if (max_price) {
    conditions.push(`vp.base_price <= $${idx++}`);
    params.push(Number(max_price));
  }
  if (capacity) {
    conditions.push(`(vp.capacity_max IS NULL OR vp.capacity_max >= $${idx++})`);
    params.push(Number(capacity));
  }

  if (date) {
    const dateParamIdx = idx++;
    params.push(date);

    if (time_slot && time_slot !== 'full_day') {
      const slotParamIdx = idx++;
      params.push(time_slot);
      conditions.push(`
        NOT EXISTS (
          SELECT 1 FROM vendor_availability va
          WHERE va.vendor_id = vp.id
            AND va.event_date = $${dateParamIdx}
            AND va.status IN ('booked', 'blocked')
            AND (va.time_slot = 'full_day' OR va.time_slot = $${slotParamIdx})
        )
      `);
    } else {
      conditions.push(`
        NOT EXISTS (
          SELECT 1 FROM vendor_availability va
          WHERE va.vendor_id = vp.id
            AND va.event_date = $${dateParamIdx}
            AND va.status IN ('booked', 'blocked')
        )
      `);
    }
  }

  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;
  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  try {
    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM vendor_profiles vp
       JOIN users u ON u.id = vp.user_id
       ${whereClause}`,
      params
    );

    const listQuery = `
      SELECT vp.*, c.name_ar AS category_name, c.booking_mode, u.is_verified
      FROM vendor_profiles vp
      JOIN categories c ON c.id = vp.category_id
      JOIN users u ON u.id = vp.user_id
      ${whereClause}
      ORDER BY vp.is_featured DESC, vp.rating_avg DESC, vp.created_at DESC
      LIMIT $${idx++} OFFSET $${idx++}
    `;

    const { rows } = await pool.query(listQuery, [...params, safeLimit, offset]);

    return res.status(200).json({
      success: true,
      data: rows,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total: countRes.rows[0].total,
      },
    });
  } catch (err) {
    console.error('searchVendors error:', err);
    return res.status(500).json({ success: false, message: 'خطأ أثناء البحث في المزودين' });
  }
}

async function getVendorDetails(req, res) {
  const vendorId = Number(req.params.id);
  if (!vendorId) {
    return res.status(400).json({ success: false, message: 'معرف المزود غير صالح' });
  }

  try {
    const vendorRes = await pool.query(
      `SELECT vp.*, c.name_ar AS category_name, c.booking_mode, u.full_name AS owner_name, u.is_verified
       FROM vendor_profiles vp
       JOIN categories c ON c.id = vp.category_id
       JOIN users u ON u.id = vp.user_id
       WHERE vp.id = $1`,
      [vendorId]
    );

    if (vendorRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'مقدم الخدمة غير موجود' });
    }

    const [packagesRes, portfolioRes, reviewsRes] = await Promise.all([
      pool.query('SELECT * FROM vendor_packages WHERE vendor_id = $1 AND is_active = TRUE ORDER BY price ASC', [vendorId]),
      pool.query('SELECT * FROM portfolio_items WHERE vendor_id = $1 ORDER BY created_at DESC', [vendorId]),
      pool.query(
        `SELECT r.id, r.rating, r.comment, r.created_at, u.full_name AS customer_name
         FROM reviews r
         JOIN users u ON u.id = r.customer_id
         WHERE r.vendor_id = $1
         ORDER BY r.created_at DESC LIMIT 20`,
        [vendorId]
      ),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        ...vendorRes.rows[0],
        packages: packagesRes.rows,
        portfolio: portfolioRes.rows,
        reviews: reviewsRes.rows,
      },
    });
  } catch (err) {
    console.error('getVendorDetails error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في جلب تفاصيل المزود' });
  }
}

async function getAvailability(req, res) {
  const vendorId = Number(req.params.id);
  const { from, to } = req.query;

  if (!vendorId) {
    return res.status(400).json({ success: false, message: 'معرف المزود غير صالح' });
  }

  const conditions = ['vendor_id = $1'];
  const params = [vendorId];
  let idx = 2;

  if (from) {
    conditions.push(`event_date >= $${idx++}`);
    params.push(from);
  }
  if (to) {
    conditions.push(`event_date <= $${idx++}`);
    params.push(to);
  }

  try {
    const { rows } = await pool.query(
      `SELECT id, event_date, time_slot, status, note
       FROM vendor_availability
       WHERE ${conditions.join(' AND ')}
       ORDER BY event_date ASC, time_slot ASC`,
      params
    );

    return res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error('getAvailability error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في جلب تقويم التوفر' });
  }
}

async function updateMyAvailability(req, res) {
  const { slots } = req.body;
  if (!Array.isArray(slots) || slots.length === 0) {
    return res.status(400).json({ success: false, message: 'يجب إرسال مصفوفة مواعيد صالحة (slots)' });
  }

  const client = await pool.connect();
  let lockKey = null;

  try {
    const vpRes = await client.query('SELECT id FROM vendor_profiles WHERE user_id = $1', [req.user.id]);
    if (vpRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'لم يتم العثور على ملف مقدم الخدمة' });
    }

    const vendorId = vpRes.rows[0].id;
    lockKey = `lock:vendor_avail:${vendorId}`;
    const acquired = await redisClient.set(lockKey, '1', { NX: true, EX: 15 });
    if (!acquired) {
      return res.status(429).json({ success: false, message: 'جاري تحديث التقويم حالياً، حاول بعد ثوانٍ' });
    }

    await client.query('BEGIN');

    for (const s of slots) {
      if (!s.event_date || !['available', 'blocked', 'booked'].includes(s.status)) {
        throw new Error('بيانات موعد غير صالحة');
      }
      const slot = s.time_slot || 'full_day';

      if (s.status === 'available') {
        await client.query(
          `DELETE FROM vendor_availability
           WHERE vendor_id = $1 AND event_date = $2 AND time_slot = $3 AND status = 'blocked'`,
          [vendorId, s.event_date, slot]
        );
      } else {
        await client.query(
          `INSERT INTO vendor_availability (vendor_id, event_date, time_slot, status, note)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (vendor_id, event_date, time_slot) DO UPDATE SET
             status = EXCLUDED.status,
             note = EXCLUDED.note`,
          [vendorId, s.event_date, slot, s.status, s.note || null]
        );
      }
    }

    await client.query('COMMIT');
    return res.status(200).json({ success: true, message: 'تم تحديث تقويم التوفر بنجاح' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('updateMyAvailability error:', err);
    return res.status(400).json({ success: false, message: err.message || 'خطأ أثناء تحديث التقويم' });
  } finally {
    if (lockKey) {
      await redisClient.del(lockKey).catch(() => {});
    }
    client.release();
  }
}

module.exports = {
  getCategories,
  upsertVendorProfile,
  searchVendors,
  getVendorDetails,
  getAvailability,
  updateMyAvailability,
};
