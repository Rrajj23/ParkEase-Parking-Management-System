-- Run ONCE on the existing ParkEase database parking_lot_db23,
-- after auth_migration.sql has created app_users and migration_v2.sql has created workers.
USE parking_lot_db23;

ALTER TABLE app_users
  ADD COLUMN email VARCHAR(190) NULL AFTER username,
  ADD COLUMN full_name VARCHAR(100) NULL AFTER email,
  ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'APPROVED' AFTER active;

-- Preserve existing demo accounts and give them unique placeholder emails.
UPDATE app_users u
LEFT JOIN workers w ON w.id = u.worker_id
SET u.full_name = COALESCE(w.full_name, 'ParkEase Administrator'),
    u.email = CONCAT(u.username, '@parkease.local')
WHERE u.full_name IS NULL OR u.email IS NULL;
SET SQL_SAFE_UPDATES = 1;

ALTER TABLE app_users
  MODIFY email VARCHAR(190) NOT NULL,
  MODIFY full_name VARCHAR(100) NOT NULL,
  ADD UNIQUE INDEX uq_app_users_email (email),
  ADD INDEX idx_app_users_status_role (status, role);

-- Existing accounts remain approved. New self-registrations are created as PENDING.
UPDATE app_users SET status='APPROVED', active=TRUE WHERE status IS NULL OR status='';
