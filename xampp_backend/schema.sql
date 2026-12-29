-- =====================================================================
-- SHADIX ESPORTS — XAMPP / MySQL 8+ Complete Database Schema (v2)
-- Includes: Auth & RBAC, Wallet (Add Money/Withdraw), Tournaments,
-- 15-Minute Room Gate, Notifications, Support Tickets, Results & Audit
-- =====================================================================

CREATE DATABASE IF NOT EXISTS shadix_esports CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE shadix_esports;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(80) NOT NULL,
  ign VARCHAR(40) DEFAULT NULL,
  ff_uid VARCHAR(20) DEFAULT NULL,
  phone VARCHAR(25) DEFAULT NULL,
  role ENUM('participant','captain','moderator','admin') NOT NULL DEFAULT 'participant',
  wallet_balance INT NOT NULL DEFAULT 0,
  winning_total INT NOT NULL DEFAULT 0,
  referral_code VARCHAR(20) DEFAULT NULL,
  referred_by VARCHAR(20) DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS password_resets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_resets_user (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS teams (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL UNIQUE,
  tag VARCHAR(8) NOT NULL,
  captain_user_id INT NOT NULL,
  invite_code VARCHAR(20) DEFAULT NULL,
  region VARCHAR(40) NOT NULL DEFAULT 'India',
  members_json JSON NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (captain_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tournaments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  mode ENUM('Squad','Duo','Solo','Clash Squad','Lone Wolf 1v1') NOT NULL DEFAULT 'Squad',
  map_name VARCHAR(40) NOT NULL DEFAULT 'Bermuda',
  entry_fee INT NOT NULL DEFAULT 0,
  prize_pool INT NOT NULL DEFAULT 0,
  max_slots INT NOT NULL DEFAULT 12,
  starts_at DATETIME NOT NULL,
  status ENUM('upcoming','live','completed','cancelled') NOT NULL DEFAULT 'upcoming',
  upi_id VARCHAR(120) NOT NULL DEFAULT 'shadixesports@upi',
  rules TEXT,
  room_id VARCHAR(40) DEFAULT NULL,
  room_password VARCHAR(40) DEFAULT NULL,
  room_published TINYINT(1) NOT NULL DEFAULT 0,
  room_early_override TINYINT(1) NOT NULL DEFAULT 0,
  winner_team_name VARCHAR(80) DEFAULT NULL,
  winner_user_id INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS registrations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tournament_id INT NOT NULL,
  user_id INT NOT NULL,
  team_id INT DEFAULT NULL,
  team_name_snapshot VARCHAR(80) NOT NULL,
  captain_ign VARCHAR(40) NOT NULL,
  captain_ff_uid VARCHAR(20) NOT NULL,
  slot_number INT DEFAULT NULL,
  payment_amount INT NOT NULL DEFAULT 0,
  payment_method ENUM('UPI','WALLET','FREE') NOT NULL DEFAULT 'UPI',
  payment_utr VARCHAR(40) DEFAULT NULL,
  payment_proof_url VARCHAR(500) DEFAULT NULL,
  payment_status ENUM('pending','approved','rejected','free') NOT NULL DEFAULT 'pending',
  rejection_reason VARCHAR(255) DEFAULT NULL,
  reviewed_by_user_id INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_user_tournament (tournament_id, user_id),
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  type ENUM('deposit','withdrawal','entry_fee','prize_payout','referral_bonus','refund') NOT NULL,
  amount INT NOT NULL,
  status ENUM('pending','approved','rejected','completed') NOT NULL DEFAULT 'pending',
  upi_id VARCHAR(120) DEFAULT NULL,
  utr VARCHAR(40) DEFAULT NULL,
  proof_url VARCHAR(500) DEFAULT NULL,
  note VARCHAR(255) DEFAULT NULL,
  rejection_reason VARCHAR(255) DEFAULT NULL,
  reviewed_by_user_id INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_wallet_user (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT DEFAULT NULL,
  target_role VARCHAR(30) NOT NULL DEFAULT 'all',
  title VARCHAR(120) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(30) NOT NULL DEFAULT 'info',
  created_by_user_id INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id INT NOT NULL,
  user_id INT NOT NULL,
  read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id, user_id),
  FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS support_tickets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT 'Other',
  subject VARCHAR(120) NOT NULL,
  message TEXT NOT NULL,
  status ENUM('open','in_progress','resolved') NOT NULL DEFAULT 'open',
  admin_reply TEXT DEFAULT NULL,
  replied_by_user_id INT DEFAULT NULL,
  replied_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS match_results (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tournament_id INT NOT NULL,
  match_number INT NOT NULL DEFAULT 1,
  team_name VARCHAR(80) NOT NULL,
  team_tag VARCHAR(8) NOT NULL,
  placement INT NOT NULL,
  kills INT NOT NULL DEFAULT 0,
  placement_points INT NOT NULL DEFAULT 0,
  total_points INT NOT NULL DEFAULT 0,
  is_booyah TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS app_config (
  config_key VARCHAR(60) PRIMARY KEY,
  config_value VARCHAR(500) NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  actor_user_id INT DEFAULT NULL,
  action VARCHAR(80) NOT NULL,
  target_type VARCHAR(40) NOT NULL,
  target_id VARCHAR(40) NOT NULL,
  details TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT INTO app_config (config_key, config_value) VALUES
  ('default_upi_id', 'shadixesports@upi'),
  ('min_deposit', '20'),
  ('min_withdrawal', '50'),
  ('referral_bonus', '15'),
  ('room_release_minutes', '15')
ON DUPLICATE KEY UPDATE config_key = config_key;
