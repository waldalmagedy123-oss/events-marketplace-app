const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../../config/db');

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, phone: user.phone },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

async function register(req, res) {
  const { full_name, phone, email, password, role = 'customer', governorate = 'إب', district } = req.body;

  if (!full_name || !phone || !password) {
    return res.status(400).json({ success: false, message: 'الاسم الكامل ورقم الهاتف وكلمة المرور مطلوبة' });
  }

  const safeRole = ['customer', 'vendor'].includes(role) ? role : 'customer';

  try {
    const existing = await pool.query(
      'SELECT id FROM users WHERE phone = $1 OR ($2::text IS NOT NULL AND email = $2)',
      [phone.trim(), email ? email.trim().toLowerCase() : null]
    );

    if (existing.rows.length > 0) {
      return res.status(409).json({ success: false, message: 'رقم الهاتف أو البريد مسجل مسبقاً' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const { rows } = await pool.query(
      `INSERT INTO users (full_name, phone, email, password_hash, role, governorate, district)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, full_name, phone, email, role, governorate, district, is_verified, created_at`,
      [full_name.trim(), phone.trim(), email ? email.trim().toLowerCase() : null, passwordHash, safeRole, governorate, district || null]
    );

    const user = rows[0];
    const token = signToken(user);

    return res.status(201).json({
      success: true,
      message: 'تم إنشاء الحساب بنجاح',
      data: { user, token },
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ success: false, message: 'حدث خطأ أثناء إنشاء الحساب' });
  }
}

async function login(req, res) {
  const { identifier, password } = req.body;

  if (!identifier || !password) {
    return res.status(400).json({ success: false, message: 'يرجى إدخال رقم الهاتف/البريد وكلمة المرور' });
  }

  try {
    const { rows } = await pool.query(
      'SELECT * FROM users WHERE phone = $1 OR LOWER(email) = LOWER($1) LIMIT 1',
      [identifier.trim()]
    );

    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'بيانات الدخول غير صحيحة' });
    }

    const user = rows[0];
    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'الحساب موقوف حالياً' });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ success: false, message: 'بيانات الدخول غير صحيحة' });
    }

    const token = signToken(user);
    delete user.password_hash;

    return res.status(200).json({
      success: true,
      message: 'تم تسجيل الدخول بنجاح',
      data: { user, token },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ success: false, message: 'حدث خطأ أثناء تسجيل الدخول' });
  }
}

async function me(req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.full_name, u.phone, u.email, u.role, u.governorate, u.district, u.is_verified,
              vp.id AS vendor_profile_id, vp.brand_name, vp.is_approved
       FROM users u
       LEFT JOIN vendor_profiles vp ON vp.user_id = u.id
       WHERE u.id = $1`,
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
    }

    return res.status(200).json({ success: true, data: rows[0] });
  } catch (err) {
    console.error('Me error:', err);
    return res.status(500).json({ success: false, message: 'خطأ في جلب بيانات الحساب' });
  }
}

module.exports = { register, login, me };
