const pool = require('../config/db');

async function createNotification({ userId, title, body, refType = null, refId = null }) {
  if (!userId || !title || !body) return null;
  try {
    const { rows } = await pool.query(
      `INSERT INTO notifications (user_id, title, body, ref_type, ref_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [userId, title, body, refType, refId]
    );
    return rows[0];
  } catch (err) {
    console.error('createNotification error:', err);
    return null;
  }
}

module.exports = { createNotification };
