-- ============================================
-- STAYLINE SAMPLE DATA (v5 — prompt_01_database_seed)
-- Schema: docs/Database/FinalDB.sql (see also Current_Database.txt)
--
-- IMPORTANT — user_type.type and passwords:
--   • user_type.type MUST be role *slugs* (super_admin, manager, …) for Django RBAC.
--   • Do NOT hand-edit password_hash for real logins. Use Django hashing:
--       python manage.py seed_data
--     Optional (SQL scripts only):
--       python manage.py seed_data --print-password-hashes
--
-- Idempotent ORM seed (recommended):
--   python manage.py seed_data
-- ============================================

-- 1. USER TYPES (slug values — matches apps.accounts.models.UserRole)
INSERT INTO public.user_type (id, type) VALUES
(1, 'super_admin'),
(2, 'manager'),
(3, 'receptionist'),
(4, 'customer'),
(5, 'staff'),
(6, 'housekeeping'),
(7, 'maintenance')
ON CONFLICT (id) DO UPDATE SET type = EXCLUDED.type;

-- 2. USERS — 18 accounts (passwords via Django only; see seed_data.py USER_SPECS).
--    To load with correct pbkdf2 hashes, run:  python manage.py seed_data
--    Plaintext passwords (reference):
--      superadmin: Stayline@2026!   | managers: Manager@2026!   | reception: Reception@2026!
--      customers: Customer@2026!    | staff: Staff@2026!       | housekeeping: Housekeeping@2026!
--      maintenance: Maintenance@2026!
--
--    Example row shape (replace <HASH> with make_password output):
-- INSERT INTO public.users (id, username, email, password_hash, user_type_id, first_name, last_name, phone, is_active, is_verified) VALUES
-- (1, 'superadmin', 'superadmin@stayline.com', '<HASH_Stayline_2026>', 1, 'Ahmed', 'Admin', '+971501000001', TRUE, TRUE);

-- 3. ROOM TYPES
INSERT INTO public.room_type (id, type, description) VALUES
(1, 'Single', 'Single room for 1 person'),
(2, 'Double', 'Double room with 1 double bed'),
(3, 'Twin', 'Twin room with 2 single beds'),
(4, 'Suite', 'Suite with separate living area'),
(5, 'Apartment', 'Full apartment with kitchen'),
(6, 'Deluxe', 'Deluxe room with premium amenities'),
(7, 'Premium', 'Premium room with best view')
ON CONFLICT (id) DO UPDATE SET type = EXCLUDED.type, description = EXCLUDED.description;

-- 4. ROOMS (8 rooms — all available)
INSERT INTO public.rooms (id, room_number, room_name, room_type_id, floor_number, capacity, max_beds, area_m2, bathrooms, price_per_night, is_available, status) VALUES
(1, '415', 'Luxury Apartment 415', 5, 4, 4, 2, 85.5, 2, 250.00, TRUE, 'available'),
(2, '504', 'Deluxe Apartment 504', 5, 5, 4, 2, 90.0, 2, 280.00, TRUE, 'available'),
(3, '101', 'Standard Single Room', 1, 1, 1, 1, 25.0, 1, 80.00, TRUE, 'available'),
(4, '102', 'Standard Double Room', 2, 1, 2, 1, 35.0, 1, 120.00, TRUE, 'available'),
(5, '201', 'Twin Room', 3, 2, 2, 2, 40.0, 1, 140.00, TRUE, 'available'),
(6, '301', 'Executive Suite', 4, 3, 4, 2, 65.0, 2, 200.00, TRUE, 'available'),
(7, '401', 'Deluxe Room', 6, 4, 2, 1, 45.0, 1, 160.00, TRUE, 'available'),
(8, '501', 'Premium Room', 7, 5, 2, 1, 50.0, 1, 180.00, TRUE, 'available')
ON CONFLICT (id) DO UPDATE SET
  room_number = EXCLUDED.room_number, room_name = EXCLUDED.room_name, room_type_id = EXCLUDED.room_type_id,
  floor_number = EXCLUDED.floor_number, capacity = EXCLUDED.capacity, max_beds = EXCLUDED.max_beds,
  area_m2 = EXCLUDED.area_m2, bathrooms = EXCLUDED.bathrooms, price_per_night = EXCLUDED.price_per_night,
  is_available = EXCLUDED.is_available, status = EXCLUDED.status;

-- 5. AMENITIES
INSERT INTO public.amenity (id, name, description) VALUES
(1, 'WiFi', 'Free high-speed WiFi'),
(2, 'Air Conditioning', 'Central air conditioning'),
(3, 'Smart TV', '55-inch Smart TV with streaming'),
(4, 'Mini Bar', 'Stocked mini bar'),
(5, 'Safe', 'In-room electronic safe'),
(6, 'Balcony', 'Private balcony with view'),
(7, 'Hair Dryer', 'Professional hair dryer'),
(8, 'Kitchen', 'Full kitchen with appliances'),
(9, 'Parking', 'Free parking space'),
(10, 'Gym Access', '24/7 gym access'),
(11, 'Pool Access', 'Swimming pool access'),
(12, 'Room Service', '24/7 room service'),
(13, 'Laundry', 'Laundry service'),
(14, 'Bathtub', 'Luxury bathtub'),
(15, 'Coffee Maker', 'Nespresso coffee maker')
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description;

-- 6. ROOM AMENITY
INSERT INTO public.room_amenity (room_id, amenity_id) VALUES
(1, 1), (1, 2), (1, 3), (1, 4), (1, 5), (1, 6), (1, 7), (1, 8), (1, 9), (1, 10), (1, 11), (1, 12), (1, 13), (1, 14), (1, 15),
(2, 1), (2, 2), (2, 3), (2, 4), (2, 5), (2, 6), (2, 7), (2, 8), (2, 9), (2, 10), (2, 11), (2, 12), (2, 13), (2, 14), (2, 15),
(3, 1), (3, 2), (3, 3), (3, 7),
(4, 1), (4, 2), (4, 3), (4, 7), (4, 9),
(5, 1), (5, 2), (5, 3), (5, 7), (5, 9),
(6, 1), (6, 2), (6, 3), (6, 4), (6, 5), (6, 6), (6, 7), (6, 12), (6, 13), (6, 14),
(7, 1), (7, 2), (7, 3), (7, 4), (7, 5), (7, 7), (7, 9), (7, 12),
(8, 1), (8, 2), (8, 3), (8, 4), (8, 5), (8, 6), (8, 7), (8, 9), (8, 12), (8, 15)
ON CONFLICT (room_id, amenity_id) DO NOTHING;

-- 7. PLATFORMS
INSERT INTO public.platform (id, name, commission_rate) VALUES
(1, 'Official Website', 0.0000),
(2, 'Booking.com', 0.1500),
(3, 'Airbnb', 0.1200),
(4, 'Expedia', 0.1800),
(5, 'Agoda', 0.1600),
(6, 'Walk-in', 0.0000),
(7, 'Phone', 0.0000)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, commission_rate = EXCLUDED.commission_rate;

-- 8. ROOM PLATFORM
INSERT INTO public.room_platform (room_id, platform_id, price_usd) VALUES
(1, 1, 250.00), (1, 2, 287.50), (1, 3, 280.00), (1, 6, 250.00),
(2, 1, 280.00), (2, 2, 322.00), (2, 3, 313.60), (2, 6, 280.00),
(3, 1, 80.00), (3, 6, 80.00),
(4, 1, 120.00), (4, 6, 120.00),
(5, 1, 140.00), (5, 6, 140.00),
(6, 1, 200.00), (6, 6, 200.00),
(7, 1, 160.00), (7, 6, 160.00),
(8, 1, 180.00), (8, 6, 180.00)
ON CONFLICT DO NOTHING;

-- 9. CANCELATION REASONS
INSERT INTO public.cancelation_reason (id, reason) VALUES
(1, 'Personal Reasons'), (2, 'Travel Plans Changed'), (3, 'Medical Emergency'), (4, 'Flight Cancelled'),
(5, 'Hotel Overbooking'), (6, 'Room Maintenance Issue'), (7, 'Weather/Natural Disaster'), (8, 'No Show')
ON CONFLICT (id) DO UPDATE SET reason = EXCLUDED.reason;

-- 10. TRANSACTION TYPES / SOURCES
INSERT INTO public.transaction_type (id, type) VALUES
(1, 'Payment'), (2, 'Refund'), (3, 'Adjustment'), (4, 'Deposit'), (5, 'Cancellation Fee'), (6, 'Service Fee')
ON CONFLICT (id) DO UPDATE SET type = EXCLUDED.type;

INSERT INTO public.transaction_source (id, source) VALUES
(1, 'Website'), (2, 'Mobile App'), (3, 'Cash'), (4, 'Credit Card'), (5, 'Bank Transfer'), (6, 'PayPal'), (7, 'Stripe')
ON CONFLICT (id) DO UPDATE SET source = EXCLUDED.source;

-- 11. RESERVATIONS (10 rows — user_id must match seeded users; run seed_data for IDs)
--    Scenarios: confirmed, partial pay, cancelled, hold, completed + 5 new (2 confirmed, checked-in stay, checked-out, cancelled)
INSERT INTO public.reservation (id, user_id, room_id, platform_id, check_in, check_out, total_payment, actually_paid, confirmed, confirmation_date, confirmed_by, canceled, cancelation_date, canceled_by, cancelation_reason, cancelation_policy_rate, hold, holding_date, held_by) VALUES
(1, 7, 1, 1, '2026-04-05', '2026-04-07', 500.00, 500.00, TRUE, '2026-04-01 10:00:00', 'superadmin', FALSE, NULL, NULL, '', 1.00, FALSE, NULL, ''),
(2, 8, 2, 2, '2026-04-10', '2026-04-12', 560.00, 200.00, TRUE, '2026-04-02 14:00:00', 'manager1', FALSE, NULL, NULL, '', 1.00, FALSE, NULL, ''),
(3, 7, 3, 1, '2026-04-15', '2026-04-17', 160.00, 160.00, TRUE, '2026-04-03 09:00:00', 'superadmin', TRUE, '2026-04-10 11:00:00', 'customer1', 'Travel Plans Changed', 0.70, FALSE, NULL, ''),
(4, 8, 4, 6, '2026-04-20', '2026-04-22', 240.00, 0.00, FALSE, NULL, '', FALSE, NULL, NULL, '', 1.00, TRUE, '2026-04-01 16:00:00', 'reception1'),
(5, 7, 5, 1, '2026-03-25', '2026-03-27', 280.00, 280.00, TRUE, '2026-03-20 10:00:00', 'superadmin', FALSE, NULL, NULL, '', 1.00, FALSE, NULL, ''),
(6, 7, 3, 1, '2026-05-01', '2026-05-03', 160.00, 160.00, TRUE, '2026-03-28 12:00:00', 'manager1', FALSE, NULL, NULL, '', 1.00, FALSE, NULL, ''),
(7, 8, 4, 1, '2026-05-10', '2026-05-12', 240.00, 240.00, TRUE, '2026-03-29 09:00:00', 'reception2', FALSE, NULL, NULL, '', 1.00, FALSE, NULL, ''),
(8, 9, 6, 1, '2026-03-28', '2026-04-05', 1200.00, 600.00, TRUE, '2026-03-27 08:00:00', 'reception1', FALSE, NULL, NULL, '', 1.00, FALSE, NULL, ''),
(9, 10, 7, 1, '2026-03-10', '2026-03-20', 1600.00, 1600.00, TRUE, '2026-03-08 11:00:00', 'superadmin', FALSE, NULL, NULL, '', 1.00, FALSE, NULL, ''),
(10, 11, 8, 2, '2026-06-01', '2026-06-04', 540.00, 0.00, FALSE, NULL, '', TRUE, '2026-03-29 15:00:00', 'customer5', 'Personal Reasons', 1.00, FALSE, NULL, '')
ON CONFLICT (id) DO UPDATE SET
  user_id = EXCLUDED.user_id, room_id = EXCLUDED.room_id, platform_id = EXCLUDED.platform_id,
  check_in = EXCLUDED.check_in, check_out = EXCLUDED.check_out, total_payment = EXCLUDED.total_payment,
  actually_paid = EXCLUDED.actually_paid, confirmed = EXCLUDED.confirmed, confirmation_date = EXCLUDED.confirmation_date,
  confirmed_by = EXCLUDED.confirmed_by, canceled = EXCLUDED.canceled, cancelation_date = EXCLUDED.cancelation_date,
  canceled_by = EXCLUDED.canceled_by, cancelation_reason = EXCLUDED.cancelation_reason,
  cancelation_policy_rate = EXCLUDED.cancelation_policy_rate, hold = EXCLUDED.hold, holding_date = EXCLUDED.holding_date, held_by = EXCLUDED.held_by;

-- user_id map (after 18 users inserted in order seed_data.py): 1 superadmin, 2-3 managers, 4-6 reception, 7-11 customers, 12-13 staff, 14-16 hk, 17-18 maintenance

-- 12. TRANSACTIONS LOG (10 rows)
INSERT INTO public.transactions_log (id, reservation_id, transaction_type_id, transaction_source_id, amount, creation_date, created_by) VALUES
(1, 1, 1, 4, 200.00, '2026-04-01 10:05:00', 'customer1'),
(2, 1, 1, 4, 300.00, '2026-04-05 14:00:00', 'customer1'),
(3, 2, 1, 4, 200.00, '2026-04-02 14:05:00', 'customer2'),
(4, 3, 1, 4, 160.00, '2026-04-03 09:05:00', 'customer1'),
(5, 3, 2, 4, -112.00, '2026-04-10 11:30:00', 'superadmin'),
(6, 5, 1, 4, 280.00, '2026-03-20 10:05:00', 'customer1'),
(7, 6, 1, 4, 160.00, '2026-03-28 12:10:00', 'customer1'),
(8, 7, 1, 4, 240.00, '2026-03-29 09:05:00', 'customer2'),
(9, 8, 1, 4, 600.00, '2026-03-27 08:15:00', 'customer3'),
(10, 9, 1, 4, 1600.00, '2026-03-18 14:00:00', 'customer4')
ON CONFLICT (id) DO UPDATE SET
  reservation_id = EXCLUDED.reservation_id, transaction_type_id = EXCLUDED.transaction_type_id,
  transaction_source_id = EXCLUDED.transaction_source_id, amount = EXCLUDED.amount,
  creation_date = EXCLUDED.creation_date, created_by = EXCLUDED.created_by;

-- 13. DOOR LOCKS — status uses active | inactive | error (Django LockStatus)
INSERT INTO public.door_lock (id, room_id, lock_serial_number, card_id, access_code, last_accessed, status, battery_level, firmware_version) VALUES
(1, 1, 'LOCK-415-001', 'encrypted_card_415', 'encrypted_code_415', '2026-04-01 10:30:00', 'active', 85, '2.1.0'),
(2, 2, 'LOCK-504-001', 'encrypted_card_504', 'encrypted_code_504', '2026-04-01 09:15:00', 'active', 92, '2.1.0'),
(3, 3, 'LOCK-101-001', 'encrypted_card_101', 'encrypted_code_101', '2026-03-30 18:45:00', 'active', 78, '2.0.5'),
(4, 4, 'LOCK-102-001', 'encrypted_card_102', 'encrypted_code_102', '2026-03-31 14:20:00', 'inactive', 65, '2.0.5'),
(5, 5, 'LOCK-201-001', 'encrypted_card_201', 'encrypted_code_201', '2026-04-01 08:00:00', 'inactive', 88, '2.1.0'),
(6, 6, 'LOCK-301-001', 'encrypted_card_301', 'encrypted_code_301', '2026-03-29 16:30:00', 'active', 95, '2.1.0'),
(7, 7, 'LOCK-401-001', 'encrypted_card_401', 'encrypted_code_401', '2026-03-28 11:00:00', 'error', 15, '2.0.5'),
(8, 8, 'LOCK-501-001', 'encrypted_card_501', 'encrypted_code_501', '2026-04-01 07:30:00', 'active', 90, '2.1.0')
ON CONFLICT (id) DO UPDATE SET
  room_id = EXCLUDED.room_id, lock_serial_number = EXCLUDED.lock_serial_number, card_id = EXCLUDED.card_id,
  access_code = EXCLUDED.access_code, last_accessed = EXCLUDED.last_accessed, status = EXCLUDED.status,
  battery_level = EXCLUDED.battery_level, firmware_version = EXCLUDED.firmware_version;

-- 14. ACCESS LOGS (19 rows)
INSERT INTO public.access_log (id, lock_id, user_id, access_time, access_method, success, error_message) VALUES
(1, 1, 7, '2026-04-01 10:30:00', 'card', TRUE, NULL),
(2, 1, 7, '2026-04-01 18:45:00', 'card', TRUE, NULL),
(3, 1, 7, '2026-04-01 22:15:00', 'code', TRUE, NULL),
(4, 2, 8, '2026-04-01 09:15:00', 'card', TRUE, NULL),
(5, 2, 8, '2026-04-01 14:30:00', 'card', TRUE, NULL),
(6, 3, NULL, '2026-03-30 19:00:00', 'card', FALSE, 'Invalid card'),
(7, 3, NULL, '2026-03-30 19:01:00', 'code', FALSE, 'Invalid code'),
(8, 4, 14, '2026-03-31 10:00:00', 'card', TRUE, NULL),
(9, 5, 17, '2026-04-01 08:00:00', 'card', TRUE, NULL),
(10, 6, 9, '2026-03-29 11:00:00', 'code', TRUE, NULL),
(11, 7, 12, '2026-03-28 09:00:00', 'card', TRUE, NULL),
(12, 8, NULL, '2026-04-01 20:00:00', 'code', FALSE, 'Invalid code'),
(13, 1, 4, '2026-04-02 07:00:00', 'card', TRUE, NULL),
(14, 2, 15, '2026-04-02 12:00:00', 'card', TRUE, NULL),
(15, 3, 18, '2026-04-03 14:30:00', 'card', TRUE, NULL),
(16, 4, 10, '2026-03-15 10:00:00', 'card', TRUE, NULL),
(17, 5, 11, '2026-03-16 08:30:00', 'code', TRUE, NULL),
(18, 6, NULL, '2026-03-30 21:00:00', 'card', FALSE, 'Invalid card'),
(19, 7, 2, '2026-03-27 16:00:00', 'card', TRUE, NULL)
ON CONFLICT (id) DO UPDATE SET
  lock_id = EXCLUDED.lock_id, user_id = EXCLUDED.user_id, access_time = EXCLUDED.access_time,
  access_method = EXCLUDED.access_method, success = EXCLUDED.success, error_message = EXCLUDED.error_message;

-- 15. MAINTENANCE SCHEDULES (8 rows)
INSERT INTO public.maintenance_schedule (id, room_id, scheduled_by_id, start_datetime, end_datetime, maintenance_type, status, notes) VALUES
(1, 7, 2, '2026-04-05 09:00:00', '2026-04-05 17:00:00', 'repair', 'scheduled', 'Battery replacement needed'),
(2, 3, 3, '2026-04-06 10:00:00', '2026-04-06 14:00:00', 'cleaning', 'scheduled', 'Deep cleaning requested'),
(3, 1, 12, '2026-04-03 08:00:00', '2026-04-03 12:00:00', 'inspection', 'completed', 'Monthly safety inspection'),
(4, 2, 13, '2026-04-04 08:00:00', '2026-04-04 12:00:00', 'inspection', 'scheduled', 'Monthly safety inspection'),
(5, 6, 17, '2026-04-08 10:00:00', '2026-04-08 14:00:00', 'hvac', 'in_progress', 'Filter replacement'),
(6, 4, 6, '2026-04-09 09:00:00', '2026-04-09 11:00:00', 'plumbing', 'scheduled', 'Leak check'),
(7, 5, 2, '2026-03-20 08:00:00', '2026-03-20 12:00:00', 'deep_clean', 'completed', 'Post-event cleaning'),
(8, 8, 18, '2026-04-12 15:00:00', '2026-04-12 18:00:00', 'electrical', 'scheduled', 'Socket inspection')
ON CONFLICT (id) DO UPDATE SET
  room_id = EXCLUDED.room_id, scheduled_by_id = EXCLUDED.scheduled_by_id,
  start_datetime = EXCLUDED.start_datetime, end_datetime = EXCLUDED.end_datetime,
  maintenance_type = EXCLUDED.maintenance_type, status = EXCLUDED.status, notes = EXCLUDED.notes;

-- PostgreSQL: after manual inserts, reset sequences (example):
-- SELECT setval(pg_get_serial_sequence('public.users','id'), (SELECT COALESCE(MAX(id),1) FROM public.users));
-- (repeat for reservation, transactions_log, access_log, maintenance_schedule, door_lock, …)
