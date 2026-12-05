const pool = require('../../config/db');

async function getVendorIdByUser(userId) {
  const { rows } = await pool.query('SELECT id FROM vendor_profiles WHERE user_id = $1', [userId]);
  return rows[0]?.id || null;
}

async function getMyPackages(req, res) {
  try {
    const vendorId = await getVendorIdByUser(req.user.id);
    if (!vendorId) {
      return res.status(404).json({ success: false, message: 'لا يوجد ملف مقدم خدمة مرتبط بحسابك' });
    }

    const { rows } = await pool.query(
      'SELECT * FROM vendor_packages WHERE vendor_id = $1 ORDER BY id DESC',
      [vendorId]
    );
    return res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error('getMyPackages error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في جلب الباقات' });
  }
}

async function createPackage(req, res) {
  const { title, description, price, duration_hours, deliverable_days } = req.body;

  if (!title || price === undefined || Number(price) <= 0) {
    return res.status(400).json({ success: false, message: 'عنوان الباقة وسعرها (أكبر من صفر) مطلوبان' });
  }

  try {
    const vendorId = await getVendorIdByUser(req.user.id);
    if (!vendorId) {
      return res.status(404).json({ success: false, message: 'لا يوجد ملف مقدم خدمة مرتبط بحسابك' });
    }

    const { rows } = await pool.query(
      `INSERT INTO vendor_packages (vendor_id, title, description, price, duration_hours, deliverable_days, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE)
       RETURNING *`,
      [
        vendorId,
        title.trim(),
        description ? description.trim() : null,
        Number(price),
        duration_hours !== undefined && duration_hours !== null ? Number(duration_hours) : null,
        deliverable_days !== undefined && deliverable_days !== null ? Number(deliverable_days) : null,
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'تمت إضافة الباقة بنجاح',
      data: rows[0],
    });
  } catch (err) {
    console.error('createPackage error:', err);
    return res.status(500).json({ success: false, message: 'خطأ أثناء إضافة الباقة' });
  }
}

async function updatePackage(req, res) {
  const packageId = Number(req.params.packageId);
  const { title, description, price, duration_hours, deliverable_days, is_active } = req.body;

  if (!packageId) {
    return res.status(400).json({ success: false, message: 'معرف الباقة غير صالح' });
  }

  try {
    const vendorId = await getVendorIdByUser(req.user.id);
    if (!vendorId) {
      return res.status(404).json({ success: false, message: 'لا يوجد ملف مقدم خدمة مرتبط بحسابك' });
    }

    const { rows } = await pool.query(
      `UPDATE vendor_packages
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           price = COALESCE($3, price),
           duration_hours = COALESCE($4, duration_hours),
           deliverable_days = COALESCE($5, deliverable_days),
           is_active = COALESCE($6, is_active)
       WHERE id = $7 AND vendor_id = $8
       RETURNING *`,
      [
        title ? title.trim() : null,
        description !== undefined ? description : null,
        price !== undefined ? Number(price) : null,
        duration_hours !== undefined ? Number(duration_hours) : null,
        deliverable_days !== undefined ? Number(deliverable_days) : null,
        typeof is_active === 'boolean' ? is_active : null,
        packageId,
        vendorId,
      ]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'الباقة غير موجودة' });
    }

    return res.status(200).json({
      success: true,
      message: 'تم تحديث الباقة بنجاح',
      data: rows[0],
    });
  } catch (err) {
    console.error('updatePackage error:', err);
    return res.status(500).json({ success: false, message: 'خطأ أثناء تحديث الباقة' });
  }
}

async function getMyPortfolio(req, res) {
  try {
    const vendorId = await getVendorIdByUser(req.user.id);
    if (!vendorId) {
      return res.status(404).json({ success: false, message: 'لا يوجد ملف مقدم خدمة مرتبط بحسابك' });
    }

    const { rows } = await pool.query(
      'SELECT * FROM portfolio_items WHERE vendor_id = $1 ORDER BY created_at DESC',
      [vendorId]
    );
    return res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error('getMyPortfolio error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في جلب معرض الأعمال' });
  }
}

async function addPortfolioItem(req, res) {
  const { media_type, media_url, thumbnail_url, caption } = req.body;

  if (!['image', 'video', 'audio'].includes(media_type) || !media_url || !String(media_url).trim()) {
    return res.status(400).json({
      success: false,
      message: 'نوع الوسيط (image, video, audio) ورابط الوسيط (media_url) مطلوبان',
    });
  }

  try {
    const vendorId = await getVendorIdByUser(req.user.id);
    if (!vendorId) {
      return res.status(404).json({ success: false, message: 'لا يوجد ملف مقدم خدمة مرتبط بحسابك' });
    }

    const { rows } = await pool.query(
      `INSERT INTO portfolio_items (vendor_id, media_type, media_url, thumbnail_url, caption)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        vendorId,
        media_type,
        String(media_url).trim(),
        thumbnail_url ? String(thumbnail_url).trim() : null,
        caption ? String(caption).trim() : null,
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'تمت إضافة العنصر إلى معرض الأعمال بنجاح',
      data: rows[0],
    });
  } catch (err) {
    console.error('addPortfolioItem error:', err);
    return res.status(500).json({ success: false, message: 'خطأ أثناء إضافة عنصر لمعرض الأعمال' });
  }
}

async function deletePortfolioItem(req, res) {
  const itemId = Number(req.params.itemId);
  if (!itemId) {
    return res.status(400).json({ success: false, message: 'معرف العنصر غير صالح' });
  }

  try {
    const vendorId = await getVendorIdByUser(req.user.id);
    if (!vendorId) {
      return res.status(404).json({ success: false, message: 'لا يوجد ملف مقدم خدمة مرتبط بحسابك' });
    }

    const { rowCount } = await pool.query(
      'DELETE FROM portfolio_items WHERE id = $1 AND vendor_id = $2',
      [itemId, vendorId]
    );

    if (rowCount === 0) {
      return res.status(404).json({ success: false, message: 'عنصر المعرض غير موجود' });
    }

    return res.status(200).json({ success: true, message: 'تم حذف العنصر من معرض الأعمال' });
  } catch (err) {
    console.error('deletePortfolioItem error:', err);
    return res.status(500).json({ success: false, message: 'خطأ أثناء حذف عنصر المعرض' });
  }
}

module.exports = {
  getMyPackages,
  createPackage,
  updatePackage,
  getMyPortfolio,
  addPortfolioItem,
  deletePortfolioItem,
};
