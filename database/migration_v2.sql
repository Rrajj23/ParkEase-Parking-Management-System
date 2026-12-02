-- Run this ONCE on an existing ParkEase database created with the original schema.sql.
USE parking_lot_db23;

CREATE TABLE IF NOT EXISTS workers (
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 worker_code VARCHAR(20) NOT NULL UNIQUE,
 full_name VARCHAR(100) NOT NULL,
 active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT IGNORE INTO workers (worker_code, full_name) VALUES
('W001','Alex Morgan'),('W002','Jamie Taylor'),('W003','Sam Jordan');

CREATE TABLE IF NOT EXISTS worker_shifts (
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 worker_id BIGINT NOT NULL,
 start_time DATETIME NOT NULL,
 end_time DATETIME NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
 CONSTRAINT fk_shift_worker FOREIGN KEY (worker_id) REFERENCES workers(id),
 INDEX idx_shift_worker_start (worker_id, start_time), INDEX idx_shift_start (start_time)
);

CREATE TABLE IF NOT EXISTS activity_logs (
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 worker_id BIGINT NOT NULL,
 session_id BIGINT NULL,
 action_type VARCHAR(30) NOT NULL,
 details VARCHAR(500) NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (worker_id) REFERENCES workers(id),
 FOREIGN KEY (session_id) REFERENCES parking_sessions(id),
 INDEX idx_activity_worker_time (worker_id,created_at)
);

-- These ALTER statements are intended to be run once. If a column already exists,
-- remove that individual statement before running the migration again.
ALTER TABLE parking_sessions ADD COLUMN ticket_code VARCHAR(40) NULL;
ALTER TABLE parking_sessions ADD COLUMN entry_worker_id BIGINT NULL;
ALTER TABLE parking_sessions ADD COLUMN exit_worker_id BIGINT NULL;
ALTER TABLE parking_sessions ADD COLUMN payment_method VARCHAR(20) NULL;
ALTER TABLE parking_sessions ADD COLUMN payment_status VARCHAR(20) NOT NULL DEFAULT 'PENDING';
UPDATE parking_sessions SET ticket_code=CONCAT('OLD-', LPAD(id, 8, '0')) WHERE ticket_code IS NULL;
UPDATE parking_sessions SET entry_worker_id=(SELECT id FROM workers WHERE worker_code='W001' LIMIT 1) WHERE entry_worker_id IS NULL;
UPDATE parking_sessions SET payment_status='PAID' WHERE status='COMPLETED';
ALTER TABLE parking_sessions MODIFY ticket_code VARCHAR(40) NOT NULL;
ALTER TABLE parking_sessions MODIFY entry_worker_id BIGINT NOT NULL;
ALTER TABLE parking_sessions ADD UNIQUE INDEX idx_ticket_code (ticket_code);
ALTER TABLE parking_sessions ADD INDEX idx_entry_worker_time (entry_worker_id,entry_time);
ALTER TABLE parking_sessions ADD INDEX idx_exit_worker_time (exit_worker_id,exit_time);
