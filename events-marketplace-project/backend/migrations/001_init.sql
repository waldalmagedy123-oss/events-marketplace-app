BEGIN;

CREATE TABLE IF NOT EXISTS users (
    id              BIGSERIAL PRIMARY KEY,
    full_name       VARCHAR(150) NOT NULL,
    phone           VARCHAR(25) UNIQUE NOT NULL,
    email           VARCHAR(150) UNIQUE,
    password_hash   TEXT NOT NULL,
    role            VARCHAR(20) NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'vendor', 'admin')),
    governorate     VARCHAR(60) DEFAULT 'إب',
    district        VARCHAR(80),
    is_verified     BOOLEAN DEFAULT FALSE,
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
    id              SERIAL PRIMARY KEY,
    name_ar         VARCHAR(100) NOT NULL,
    name_en         VARCHAR(100),
    booking_mode    VARCHAR(25) NOT NULL CHECK (booking_mode IN ('instant_fixed', 'quote_request', 'remote_digital')),
    sort_order      INT DEFAULT 0
);

CREATE TABLE IF NOT EXISTS vendor_profiles (
    id                  BIGSERIAL PRIMARY KEY,
    user_id             BIGINT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category_id         INT NOT NULL REFERENCES categories(id),
    brand_name          VARCHAR(150) NOT NULL,
    bio                 TEXT,
    governorate         VARCHAR(60) NOT NULL,
    district            VARCHAR(80),
    address_details     TEXT,
    capacity_min        INT,
    capacity_max        INT,
    base_price          NUMERIC(12, 2),
    deposit_percent     NUMERIC(5, 2) DEFAULT 30.00,
    commission_percent  NUMERIC(5, 2) DEFAULT 10.00,
    is_featured         BOOLEAN DEFAULT FALSE,
    is_approved         BOOLEAN DEFAULT FALSE,
    rating_avg          NUMERIC(3, 2) DEFAULT 0.00,
    rating_count        INT DEFAULT 0,
    created_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vendor_packages (
    id                  BIGSERIAL PRIMARY KEY,
    vendor_id           BIGINT NOT NULL REFERENCES vendor_profiles(id) ON DELETE CASCADE,
    title               VARCHAR(150) NOT NULL,
    description         TEXT,
    price               NUMERIC(12, 2) NOT NULL,
    duration_hours      NUMERIC(4, 1),
    deliverable_days    INT,
    is_active           BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS portfolio_items (
    id              BIGSERIAL PRIMARY KEY,
    vendor_id       BIGINT NOT NULL REFERENCES vendor_profiles(id) ON DELETE CASCADE,
    media_type      VARCHAR(15) NOT NULL CHECK (media_type IN ('image', 'video', 'audio')),
    media_url       TEXT NOT NULL,
    thumbnail_url   TEXT,
    caption         VARCHAR(255),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vendor_availability (
    id              BIGSERIAL PRIMARY KEY,
    vendor_id       BIGINT NOT NULL REFERENCES vendor_profiles(id) ON DELETE CASCADE,
    event_date      DATE NOT NULL,
    time_slot       VARCHAR(30) NOT NULL DEFAULT 'full_day',
    status          VARCHAR(20) NOT NULL CHECK (status IN ('available', 'blocked', 'booked')),
    note            VARCHAR(200),
    UNIQUE (vendor_id, event_date, time_slot)
);

CREATE TABLE IF NOT EXISTS events (
    id              BIGSERIAL PRIMARY KEY,
    customer_id     BIGINT NOT NULL REFERENCES users(id),
    event_title     VARCHAR(150) NOT NULL,
    event_type      VARCHAR(80),
    event_date      DATE NOT NULL,
    governorate     VARCHAR(60) NOT NULL,
    district        VARCHAR(80),
    venue_address   TEXT,
    guest_count     INT,
    status          VARCHAR(25) DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'completed', 'cancelled')),
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookings (
    id                  BIGSERIAL PRIMARY KEY,
    event_id            BIGINT REFERENCES events(id) ON DELETE SET NULL,
    customer_id         BIGINT NOT NULL REFERENCES users(id),
    vendor_id           BIGINT NOT NULL REFERENCES vendor_profiles(id),
    package_id          BIGINT REFERENCES vendor_packages(id),
    booking_mode        VARCHAR(25) NOT NULL,
    event_date          DATE,
    event_details       TEXT,
    quoted_price        NUMERIC(12, 2),
    agreed_price        NUMERIC(12, 2),
    deposit_amount      NUMERIC(12, 2),
    commission_amount   NUMERIC(12, 2),
    status              VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (
        status IN (
            'pending', 'quote_sent', 'awaiting_deposit',
            'confirmed', 'in_progress', 'delivered',
            'completed', 'cancelled', 'disputed'
        )
    ),
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    updated_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
    id                  BIGSERIAL PRIMARY KEY,
    booking_id          BIGINT NOT NULL REFERENCES bookings(id),
    payer_id            BIGINT NOT NULL REFERENCES users(id),
    amount              NUMERIC(12, 2) NOT NULL,
    currency            VARCHAR(10) DEFAULT 'YER',
    payment_method      VARCHAR(40),
    gateway_ref         VARCHAR(150),
    escrow_status       VARCHAR(25) DEFAULT 'held' CHECK (escrow_status IN ('held', 'released_to_vendor', 'refunded')),
    paid_at             TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS messages (
    id              BIGSERIAL PRIMARY KEY,
    booking_id      BIGINT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    sender_id       BIGINT NOT NULL REFERENCES users(id),
    body            TEXT,
    attachment_url  TEXT,
    sent_at         TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reviews (
    id              BIGSERIAL PRIMARY KEY,
    booking_id      BIGINT UNIQUE NOT NULL REFERENCES bookings(id),
    customer_id     BIGINT NOT NULL REFERENCES users(id),
    vendor_id       BIGINT NOT NULL REFERENCES vendor_profiles(id),
    rating          INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment         TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       VARCHAR(150) NOT NULL,
    body        TEXT NOT NULL,
    ref_type    VARCHAR(30),
    ref_id      BIGINT,
    is_read     BOOLEAN DEFAULT FALSE,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vendors_search ON vendor_profiles (governorate, district, category_id, is_approved);
CREATE INDEX IF NOT EXISTS idx_vendors_price ON vendor_profiles (base_price);
CREATE INDEX IF NOT EXISTS idx_availability_lookup ON vendor_availability (vendor_id, event_date, status);
CREATE INDEX IF NOT EXISTS idx_bookings_vendor_date ON bookings (vendor_id, event_date, status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications (user_id, is_read, created_at DESC);

INSERT INTO categories (name_ar, name_en, booking_mode, sort_order) VALUES
('القاعات والاستراحات', 'Halls & Lounges', 'instant_fixed', 1),
('الطبخ والولائم', 'Catering & Chefs', 'instant_fixed', 2),
('التصوير الفوتوغرافي والفيديو', 'Photography & Videography', 'instant_fixed', 3),
('المنشدون والمغنون', 'Vocalists & Singers', 'quote_request', 4),
('فرق المزمار والفنون الشعبية', 'Folk & Mizmar Bands', 'quote_request', 5),
('الممثلون والمشاهير', 'Actors & Celebrities', 'quote_request', 6),
('المونتاج والإنتاج الرقمي', 'Video Editing & Post-Production', 'remote_digital', 7)
ON CONFLICT DO NOTHING;

COMMIT;
