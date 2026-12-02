-- Run this ONCE on the existing ParkEase database parking_lot_db23.
-- Initial demo credentials are listed in README.md. Change them after first login.
USE parking_lot_db23;

CREATE TABLE IF NOT EXISTS app_users (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_salt CHAR(32) NOT NULL,
  password_hash CHAR(64) NOT NULL,
  role VARCHAR(20) NOT NULL,
  worker_id BIGINT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_app_user_worker FOREIGN KEY (worker_id) REFERENCES workers(id),
  CONSTRAINT chk_app_user_role CHECK (role IN ('ADMIN','WORKER'))
);

INSERT IGNORE INTO app_users (username,password_salt,password_hash,role,worker_id) VALUES
('admin','b78cae2bfe62c31bd59a10b92e23dcdf','541cb40d70b0d2723991e851fe779eb4522369a5a496b08edaec419fbb9b0429','ADMIN',NULL);

INSERT IGNORE INTO app_users (username,password_salt,password_hash,role,worker_id)
SELECT 'worker1','76fe8db9b9c6d471294396238d748d06','2260b1999323f5564ef9a56130142aa5ca360720c2379d4d67dc87e9bc19b4c8','WORKER',id FROM workers WHERE worker_code='W001';

INSERT IGNORE INTO app_users (username,password_salt,password_hash,role,worker_id)
SELECT 'worker2','9d34894a8f2920f240d095e420f216b1','1079247d1b38b80807b0dd8d47ceb339e5423aab16c5e9e470ba3b4d0f7fb74e','WORKER',id FROM workers WHERE worker_code='W002';

INSERT IGNORE INTO app_users (username,password_salt,password_hash,role,worker_id)
SELECT 'worker3','339cce61d6a082a0716fb150ebe5b5e4','1ef9c18db2e27e570801739ff88c16af49b96bf24b44ead0318f5df2a11fba88','WORKER',id FROM workers WHERE worker_code='W003';
