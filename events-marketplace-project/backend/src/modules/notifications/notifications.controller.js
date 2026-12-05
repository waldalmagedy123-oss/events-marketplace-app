const pool = require('../../config/db');

async function getMyNotifications(req, res) {
  const unreadOnly = req.query.unread_only === 'true';

  try {
    const query = unreadOnly
      ? 'SELECT * FROM notifications WHERE user_id = $1 AND is_read = FALSE ORDER BY created_at DESC LIMIT 50'
      : 'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50';

    const { rows } = await pool.query(query, [req.user.id]);
    return res.status(200).json({ success: true, data: rows });
  } catch (err) {
    console.error('getMyNotifications error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في جلب الإشعارات' });
  }
}

async function markAsRead(req, res) {
  const notifId = Number(req.params.id);
  if (!notifId) {
    return res.status(400).json({ success: false, message: 'معرف الإشعار غير صالح' });
  }

  try {
    const { rows } = await pool.query(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [notifId, req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'الإشعار غير موجود' });
    }

    return res.status(200).json({ success: true, data: rows[0] });
  } catch (err) {
    console.error('markAsRead error:', err);
    return res.status(500).json({ success: false, message: 'خطأ أثناء تحديث حالة الإشعار' });
  }
}

module.exports = { getMyNotifications, markAsRead };
