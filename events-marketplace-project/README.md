# منصة خدمات الحفلات والمناسبات (Events Marketplace)

مشروع متكامل يجمع مقدمي خدمات الحفلات والمناسبات (القاعات، الطبخ والولائم، التصوير، المنشدين، المغنين، فرق المزمار والفنون الشعبية، الممثلين، المشاهير، والمونتاج الرقمي) في تطبيق واحد.

## محتويات الحزمة
- `backend/`: خادم Node.js + Express + PostgreSQL + Redis، يشمل الترحيل (Migrations)، البيانات التجريبية (Seed)، المسارات الثلاثة للحجز (`instant_fixed`, `quote_request`, `remote_digital`)، نظام العربون (`Escrow`)، المناسبات المجمّعة، التقييمات، الباقات ومعرض الأعمال، المحادثة، الإشعارات، ولوحة الإدارة.
- `flutter_app/`: تطبيق Flutter داعم للعربية (RTL) بواجهات العميل ومقدم الخدمة.

## خطوات التشغيل السريعة للـ Backend
```bash
cd backend
docker compose up -d
cp .env.example .env
npm install
npm run migrate
npm run seed
npm run dev
```
