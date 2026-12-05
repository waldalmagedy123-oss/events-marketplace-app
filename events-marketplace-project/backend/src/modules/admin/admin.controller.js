const pool = require('../../config/db');

async function listVendorsForAdmin(req, res) {
  const { status = 'pending' } = req.query;

  let whereClause = '';
  if (status === 'pending') {
    whereClause = 'WHERE vp.is_approved = FALSE';
  } else if (status === 'approved') {
    whereClause = 'WHERE vp.is_approved = TRUE';
  }

  try {
    const { rows } = await pool.query(
      `SELECT vp.*, c.name_ar AS category_name, u.full_name, u.phone, u.is_verified, u.is_active
       FROM vendor_profiles vp
       JOIN categories c ON c.id = vp.category_id
       JOIN users u ON u.id = vp.user_id
       ${whereClause}
       ORDER BY vp.created_at DESC`
    );

    return res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error('listVendorsForAdmin error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في جلب قائمة المزودين للإدارة' });
  }
}

async function reviewVendor(req, res) {
  const vendorId = Number(req.params.id);
  const { is_approved, is_verified, is_featured, commission_percent } = req.body;

  if (!vendorId || typeof is_approved !== 'boolean') {
    return res.status(400).json({
      success: false,
      message: 'معرف المزود وحالة الاعتماد (is_approved: boolean) مطلوبان',
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const vpRes = await client.query(
      `UPDATE vendor_profiles
       SET is_approved = $1,
           is_featured = COALESCE($2, is_featured),
           commission_percent = COALESCE($3, commission_percent)
       WHERE id = $4
       RETURNING *`,
      [
        is_approved,
        typeof is_featured === 'boolean' ? is_featured : null,
        commission_percent !== undefined ? Number(commission_percent) : null,
        vendorId,
      ]
    );

    if (vpRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'ملف المزود غير موجود' });
    }

    const vendor = vpRes.rows[0];
    if (typeof is_verified === 'boolean') {
      await client.query('UPDATE users SET is_verified = $1 WHERE id = $2', [is_verified, vendor.user_id]);
    }

    await client.query('COMMIT');

    return res.status(200).json({
      success: true,
      message: is_approved ? 'تم اعتماد المزود وظهوره في المنصة' : 'تم تعليق اعتماد المزود',
      data: vendor,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('reviewVendor error:', err);
    return res.status(500).json({ success: false, message: 'خطأ أثناء مراجعة المزود' });
  } finally {
    client.release();
  }
}

async function getOverviewStats(req, res) {
  try {
    const [usersRes, vendorsRes, bookingsRes, escrowRes] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS total_users FROM users'),
      pool.query('SELECT COUNT(*)::int AS total_vendors, COUNT(*) FILTER (WHERE is_approved = TRUE)::int AS approved_vendors FROM vendor_profiles'),
      pool.query('SELECT COUNT(*)::int AS total_bookings, COUNT(*) FILTER (WHERE status = 'confirmed')::int AS confirmed_bookings FROM bookings'),
      pool.query('SELECT COALESCE(SUM(amount), 0)::numeric(14,2) AS held_escrow FROM payments WHERE escrow_status = 'held''),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        ...usersRes.rows[0],
        ...vendorsRes.rows[0],
        ...bookingsRes.rows[0],
        ...escrowRes.rows[0],
      },
    });
  } catch (err) {
    console.error('getOverviewStats error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في جلب الإحصائيات' });
  }
}

module.exports = { listVendorsForAdmin, reviewVendor, getOverviewStats };
