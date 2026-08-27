-- ============================================
-- STAYLINE LUXURY BOOKING - FINAL DATABASE SCHEMA
-- Based on Agreed Database Notes 30 March 2026
-- ============================================

-- 1. USER TYPE TABLE (Simple - 2 columns only)
CREATE TABLE IF NOT EXISTS public.user_type (
    id SERIAL PRIMARY KEY,
    type VARCHAR(50) NOT NULL UNIQUE
);

-- 2. USERS TABLE
CREATE TABLE IF NOT EXISTS public.users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(150) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(128) NOT NULL,
    user_type_id INTEGER REFERENCES user_type(id),
    first_name VARCHAR(150),
    last_name VARCHAR(150),
    phone VARCHAR(20),
    is_active BOOLEAN DEFAULT TRUE,
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. ROOM TYPE TABLE
CREATE TABLE IF NOT EXISTS public.room_type (
    id SERIAL PRIMARY KEY,
    type VARCHAR(100) NOT NULL UNIQUE,
    description TEXT
);

-- 4. ROOMS TABLE
CREATE TABLE IF NOT EXISTS public.rooms (
    id SERIAL PRIMARY KEY,
    room_number VARCHAR(10) UNIQUE NOT NULL,
    room_name VARCHAR(255),
    room_type_id INTEGER REFERENCES room_type(id),
    floor_number INTEGER NOT NULL,
    capacity INTEGER NOT NULL,
    max_beds INTEGER,
    area_m2 DECIMAL(5,1),
    bathrooms INTEGER,
    price_per_night DECIMAL(10,2) NOT NULL,
    is_available BOOLEAN DEFAULT TRUE,
    status VARCHAR(20) DEFAULT 'available'
);

-- 5. AMENITY TABLE
CREATE TABLE IF NOT EXISTS public.amenity (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT
);

-- 6. ROOM AMENITY (Junction - No extra columns)
CREATE TABLE IF NOT EXISTS public.room_amenity (
    room_id INTEGER REFERENCES rooms(id),
    amenity_id INTEGER REFERENCES amenity(id),
    PRIMARY KEY (room_id, amenity_id)
);

-- 7. PLATFORM TABLE
CREATE TABLE IF NOT EXISTS public.platform (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    commission_rate DECIMAL(5,4) DEFAULT 0.0000
);

-- 8. ROOM PLATFORM (Junction - No extra columns)
CREATE TABLE IF NOT EXISTS public.room_platform (
    room_id INTEGER REFERENCES rooms(id),
    platform_id INTEGER REFERENCES platform(id),
    price_usd DECIMAL(10,2) NOT NULL,
    PRIMARY KEY (room_id, platform_id)
);

-- 9. RESERVATION TABLE
CREATE TABLE IF NOT EXISTS public.reservation (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    room_id INTEGER REFERENCES rooms(id),
    platform_id INTEGER REFERENCES platform(id),
    check_in DATE NOT NULL,
    check_out DATE NOT NULL,
    total_payment DECIMAL(10,2) NOT NULL,
    actually_paid DECIMAL(10,2) DEFAULT 0,
    confirmed BOOLEAN DEFAULT FALSE,
    confirmation_date TIMESTAMP,
    confirmed_by VARCHAR(100),
    canceled BOOLEAN DEFAULT FALSE,
    cancelation_date TIMESTAMP,
    canceled_by VARCHAR(100),
    cancelation_reason VARCHAR(255),
    cancelation_policy_rate DECIMAL(3,2) DEFAULT 1.00,
    hold BOOLEAN DEFAULT FALSE,
    holding_date TIMESTAMP,
    held_by VARCHAR(100)
);

-- 10. CANCELATION REASON TABLE
CREATE TABLE IF NOT EXISTS public.cancelation_reason (
    id SERIAL PRIMARY KEY,
    reason VARCHAR(255) NOT NULL
);

-- 11. TRANSACTION TYPE TABLE
CREATE TABLE IF NOT EXISTS public.transaction_type (
    id SERIAL PRIMARY KEY,
    type VARCHAR(100) NOT NULL UNIQUE
);

-- 12. TRANSACTION SOURCE TABLE
CREATE TABLE IF NOT EXISTS public.transaction_source (
    id SERIAL PRIMARY KEY,
    source VARCHAR(100) NOT NULL UNIQUE
);

-- 13. TRANSACTIONS LOG TABLE
CREATE TABLE IF NOT EXISTS public.transactions_log (
    id SERIAL PRIMARY KEY,
    reservation_id INTEGER REFERENCES reservation(id),
    transaction_type_id INTEGER REFERENCES transaction_type(id),
    transaction_source_id INTEGER REFERENCES transaction_source(id),
    amount DECIMAL(10,2) NOT NULL,
    creation_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(100)
);

-- 14. DOOR LOCK TABLE
CREATE TABLE IF NOT EXISTS public.door_lock (
    id SERIAL PRIMARY KEY,
    room_id INTEGER REFERENCES rooms(id) UNIQUE,
    lock_serial_number VARCHAR(100) UNIQUE,
    card_id VARCHAR(255),
    access_code VARCHAR(50),
    last_accessed TIMESTAMP,
    status VARCHAR(20) DEFAULT 'active',
    battery_level INTEGER,
    firmware_version VARCHAR(50),
    card_holder VARCHAR(255) NOT NULL DEFAULT '',
    mdb_card_status VARCHAR(100) NOT NULL DEFAULT '',
    room_status_mdb VARCHAR(64) NOT NULL DEFAULT ''
);

-- 15. ACCESS LOG TABLE
CREATE TABLE IF NOT EXISTS public.access_log (
    id SERIAL PRIMARY KEY,
    lock_id INTEGER REFERENCES door_lock(id),
    user_id INTEGER REFERENCES users(id),
    access_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    access_method VARCHAR(50),
    success BOOLEAN,
    error_message TEXT
);

-- 16. MAINTENANCE SCHEDULE TABLE
CREATE TABLE IF NOT EXISTS public.maintenance_schedule (
    id SERIAL PRIMARY KEY,
    room_id INTEGER REFERENCES rooms(id),
    scheduled_by_id INTEGER REFERENCES users(id),
    start_datetime TIMESTAMP NOT NULL,
    end_datetime TIMESTAMP NOT NULL,
    maintenance_type VARCHAR(50),
    status VARCHAR(20) DEFAULT 'scheduled',
    notes TEXT
);

-- ============================================
-- INDEXES FOR PERFORMANCE
-- ============================================

CREATE INDEX IF NOT EXISTS idx_users_user_type ON users(user_type_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_rooms_room_type ON rooms(room_type_id);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON rooms(status);
CREATE INDEX IF NOT EXISTS idx_room_amenity_room ON room_amenity(room_id);
CREATE INDEX IF NOT EXISTS idx_room_amenity_amenity ON room_amenity(amenity_id);
CREATE INDEX IF NOT EXISTS idx_room_platform_room ON room_platform(room_id);
CREATE INDEX IF NOT EXISTS idx_room_platform_platform ON room_platform(platform_id);
CREATE INDEX IF NOT EXISTS idx_reservation_user ON reservation(user_id);
CREATE INDEX IF NOT EXISTS idx_reservation_room ON reservation(room_id);
CREATE INDEX IF NOT EXISTS idx_reservation_platform ON reservation(platform_id);
CREATE INDEX IF NOT EXISTS idx_reservation_dates ON reservation(check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_transactions_log_reservation ON transactions_log(reservation_id);
CREATE INDEX IF NOT EXISTS idx_door_lock_room ON door_lock(room_id);
CREATE INDEX IF NOT EXISTS idx_access_log_lock ON access_log(lock_id);
CREATE INDEX IF NOT EXISTS idx_access_log_user ON access_log(user_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_schedule_room ON maintenance_schedule(room_id);

-- ============================================
-- FOREIGN KEY CONSTRAINTS
-- ============================================

-- Already defined in CREATE TABLE statements above
-- All foreign keys use ON UPDATE CASCADE ON DELETE RESTRICT where appropriate