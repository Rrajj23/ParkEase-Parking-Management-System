CREATE DATABASE IF NOT EXISTS parking_lot_db23;
USE parking_lot_db23;

CREATE TABLE IF NOT EXISTS workers (
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 worker_code VARCHAR(20) NOT NULL UNIQUE,
 full_name VARCHAR(100) NOT NULL,
 active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS parking_spots (
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 spot_number VARCHAR(10) NOT NULL UNIQUE,
 spot_type VARCHAR(20) NOT NULL DEFAULT 'STANDARD',
 status VARCHAR(20) NOT NULL DEFAULT 'FREE'
);

CREATE TABLE IF NOT EXISTS worker_shifts (
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 worker_id BIGINT NOT NULL,
 start_time DATETIME NOT NULL,
 end_time DATETIME NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
 CONSTRAINT fk_shift_worker FOREIGN KEY (worker_id) REFERENCES workers(id),
 INDEX idx_shift_worker_start (worker_id, start_time),
 INDEX idx_shift_start (start_time)
);

CREATE TABLE IF NOT EXISTS parking_sessions (
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 ticket_code VARCHAR(40) NOT NULL UNIQUE,
 plate_number VARCHAR(20) NOT NULL,
 vehicle_type VARCHAR(20) NOT NULL,
 spot_id BIGINT NOT NULL,
 entry_worker_id BIGINT NOT NULL,
 exit_worker_id BIGINT NULL,
 entry_time DATETIME NOT NULL,
 exit_time DATETIME NULL,
 fee DECIMAL(10,2) NULL,
 payment_method VARCHAR(20) NULL,
 payment_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
 status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
 FOREIGN KEY (spot_id) REFERENCES parking_spots(id),
 FOREIGN KEY (entry_worker_id) REFERENCES workers(id),
 FOREIGN KEY (exit_worker_id) REFERENCES workers(id),
 INDEX idx_plate_status (plate_number,status),
 INDEX idx_entry_time (entry_time),
 INDEX idx_ticket_status (ticket_code,status),
 INDEX idx_entry_worker_time (entry_worker_id,entry_time),
 INDEX idx_exit_worker_time (exit_worker_id,exit_time)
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

INSERT IGNORE INTO workers (worker_code, full_name) VALUES
('W001','Alex Morgan'),('W002','Jamie Taylor'),('W003','Sam Jordan');

INSERT IGNORE INTO parking_spots (spot_number,spot_type,status) VALUES
('A01','STANDARD','FREE'),('A02','STANDARD','FREE'),('A03','STANDARD','FREE'),('A04','STANDARD','FREE'),('A05','STANDARD','FREE'),
('A06','STANDARD','FREE'),('A07','STANDARD','FREE'),('A08','STANDARD','FREE'),('A09','STANDARD','FREE'),('A10','STANDARD','FREE'),
('B01','STANDARD','FREE'),('B02','STANDARD','FREE'),('B03','STANDARD','FREE'),('B04','STANDARD','FREE'),('B05','STANDARD','FREE'),
('B06','STANDARD','FREE'),('B07','STANDARD','FREE'),('B08','STANDARD','FREE'),('B09','STANDARD','FREE'),('B10','STANDARD','FREE');
