const bcrypt = require('bcryptjs');
const pool = require('../config/db');

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const adminPass = await bcrypt.hash('Admin@1234', 10);
    const userPass = await bcrypt.hash('User@1234', 10);

    await client.query(
      `INSERT INTO users (full_name, phone, email, password_hash, role, governorate, district, is_verified)
       VALUES ('إدارة المنصة', '770000001', 'admin@events.ye', $1, 'admin', 'إب', 'المشنة', TRUE)
       ON CONFLICT (phone) DO NOTHING`,
      [adminPass]
    );

    await client.query(
      `INSERT INTO users (full_name, phone, email, password_hash, role, governorate, district, is_verified)
       VALUES ('عميل تجريبي', '770000002', 'customer@events.ye', $1, 'customer', 'إب', 'المشنة', TRUE)
       ON CONFLICT (phone) DO UPDATE SET full_name = EXCLUDED.full_name`,
      [userPass]
    );

    const catsRes = await client.query('SELECT id, name_ar FROM categories');
    const catMap = {};
    for (const c of catsRes.rows) {
      catMap[c.name_ar] = c.id;
    }

    const samples = [
      {
        phone: '771000001',
        full_name: 'صاحب قاعة المشنة',
        category: 'القاعات والاستراحات',
        brand_name: 'قاعة المشنة الكبرى للأفراح',
        bio: 'قاعة مناسبات واسعة في إب - المشنة مع إضاءة وصوتيات متكاملة وضيافة.',
        governorate: 'إب',
        district: 'المشنة',
        capacity_min: 150,
        capacity_max: 600,
        base_price: 250000,
        pkgTitle: 'باقة الحفل المسائي الكاملة',
        pkgPrice: 250000,
        mediaType: 'image',
        mediaUrl: 'https://example.com/media/hall-mashannah.jpg',
        caption: 'منظر عام للقاعة',
      },
      {
        phone: '771000002',
        full_name: 'أبو صالح للولائم',
        category: 'الطبخ والولائم',
        brand_name: 'مطبخ الأصالة للولائم والمناسبات',
        bio: 'طبخ مندي ومظبي وعصيدة وولائم أعراس ومناسبات بجودة عالية في إب.',
        governorate: 'إب',
        district: 'الظهار',
        capacity_min: 50,
        capacity_max: 1000,
        base_price: 120000,
        pkgTitle: 'وليمة 50 شخصاً (مندي ولحوم)',
        pkgPrice: 120000,
        mediaType: 'image',
        mediaUrl: 'https://example.com/media/catering-ibb.jpg',
        caption: 'تجهيز الولائم',
      },
      {
        phone: '771000003',
        full_name: 'عدسة إب للتصوير',
        category: 'التصوير الفوتوغرافي والفيديو',
        brand_name: 'استوديو عدسة إب للمناسبات',
        bio: 'تصوير فوتوغرافي وفيديو 4K وتغطية حفلات الزفاف والتخرج والفعاليات.',
        governorate: 'إب',
        district: 'المشنة',
        capacity_min: null,
        capacity_max: null,
        base_price: 80000,
        pkgTitle: 'باقة تصوير فوتوغرافي + فيديو',
        pkgPrice: 80000,
        mediaType: 'image',
        mediaUrl: 'https://example.com/media/photo-ibb.jpg',
        caption: 'نموذج تصوير مناسبات',
      },
      {
        phone: '771000004',
        full_name: 'المنشد والفرقة الشعبية',
        category: 'فرق المزمار والفنون الشعبية',
        brand_name: 'فرقة اللواء الأخضر للمزمار والفنون',
        bio: 'فقرات مزمار وفنون شعبية وأهازيج مناسبات في محافظة إب والمناطق المجاورة.',
        governorate: 'إب',
        district: 'جبلة',
        capacity_min: null,
        capacity_max: null,
        base_price: null,
        pkgTitle: 'فقرة مزمار وفنون شعبية (ساعتان)',
        pkgPrice: 95000,
        mediaType: 'video',
        mediaUrl: 'https://example.com/media/mizmar-sample.mp4',
        caption: 'مقطع من فقرة المزمار',
      },
      {
        phone: '771000005',
        full_name: 'منتج ومصمم فيديو',
        category: 'المونتاج والإنتاج الرقمي',
        brand_name: 'بصمة مونتاج وإنتاج مرئي',
        bio: 'مونتاج احترافي، تلوين، وموشن جرافيك للمناسبات والفعاليات والمنصات عن بُعد.',
        governorate: 'إب',
        district: 'المشنة',
        capacity_min: null,
        capacity_max: null,
        base_price: 35000,
        pkgTitle: 'مونتاج فيديو مناسبة (حتى 15 دقيقة)',
        pkgPrice: 35000,
        mediaType: 'video',
        mediaUrl: 'https://example.com/media/editing-reel.mp4',
        caption: 'Showreel مونتاج',
      },
    ];

    for (const s of samples) {
      const catId = catMap[s.category];
      if (!catId) continue;

      const uRes = await client.query(
        `INSERT INTO users (full_name, phone, password_hash, role, governorate, district, is_verified)
         VALUES ($1, $2, $3, 'vendor', $4, $5, TRUE)
         ON CONFLICT (phone) DO UPDATE SET full_name = EXCLUDED.full_name
         RETURNING id`,
        [s.full_name, s.phone, userPass, s.governorate, s.district]
      );
      const vendorUserId = uRes.rows[0].id;

      const vpRes = await client.query(
        `INSERT INTO vendor_profiles (
           user_id, category_id, brand_name, bio, governorate, district,
           capacity_min, capacity_max, base_price, is_approved, is_featured
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE, TRUE)
         ON CONFLICT (user_id) DO UPDATE SET
           brand_name = EXCLUDED.brand_name,
           is_approved = TRUE,
           is_featured = TRUE
         RETURNING id`,
        [
          vendorUserId,
          catId,
          s.brand_name,
          s.bio,
          s.governorate,
          s.district,
          s.capacity_min,
          s.capacity_max,
          s.base_price,
        ]
      );
      const vendorId = vpRes.rows[0].id;

          await client.query(
      `INSERT INTO vendor_packages (vendor_id, title, description, price, is_active)
       SELECT $1::bigint, $2::varchar, $3::text, $4::numeric, TRUE
       WHERE NOT EXISTS (SELECT 1 FROM vendor_packages WHERE vendor_id = $1::bigint AND title = $2::varchar)`,
      [vendorId, s.pkgTitle, s.bio, s.pkgPrice]
    );

    await client.query(
      `INSERT INTO portfolio_items (vendor_id, media_type, media_url, caption)
       SELECT $1::bigint, $2::varchar, $3::text, $4::text
       WHERE NOT EXISTS (SELECT 1 FROM portfolio_items WHERE vendor_id = $1::bigint AND media_url = $3::text)`,
      [vendorId, s.mediaType, s.mediaUrl, s.caption]
    );

    }

    await client.query('COMMIT');
    console.log('Seed completed successfully.');
    process.exit(0);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seed failed:', err);
    process.exit(1);
  } finally {
    client.release();
  }
}

seed();
