-- White-label calling platform schema
-- Primary keys are app-generated UUIDv4 (CHAR(36)) across users / agents / campaigns / calls.
-- Applied against DB_NAME from .env via `npm run db:schema` (scripts/apply-schema.mjs).

-- ── Users (admin = platform owner, user = client created by / signed up under the admin) ──
CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  role ENUM('admin','user') NOT NULL DEFAULT 'user',
  api_key VARCHAR(64) NOT NULL,
  wallet_balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  rate_per_connected_minute DECIMAL(10,2) NOT NULL DEFAULT 3.00,
  billing_pulse_seconds INT NOT NULL DEFAULT 60,
  rate_per_unconnected_call DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  developer_access TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY users_email_unique (email),
  UNIQUE KEY users_api_key_unique (api_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Agents: Vistara AI agents linked or created in this platform and assigned to a user ──
CREATE TABLE IF NOT EXISTS agents (
  id CHAR(36) NOT NULL,
  vistara_agent_id VARCHAR(255) NOT NULL,
  user_id CHAR(36) DEFAULT NULL,
  name VARCHAR(255) NOT NULL,
  description VARCHAR(500) DEFAULT NULL,
  language VARCHAR(50) NOT NULL DEFAULT 'Hindi',
  calling_method VARCHAR(30) NOT NULL DEFAULT 'traditional',
  voice VARCHAR(50) NOT NULL DEFAULT 'meera',
  first_message TEXT DEFAULT NULL,
  system_instruction MEDIUMTEXT DEFAULT NULL,
  deliverables JSON DEFAULT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY agents_vistara_agent_id_unique (vistara_agent_id),
  KEY agents_user_id_idx (user_id),
  CONSTRAINT agents_user_id_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Campaigns: bulk-dial batches created by a user ──
CREATE TABLE IF NOT EXISTS campaigns (
  id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  agent_id CHAR(36) NOT NULL,
  name VARCHAR(255) NOT NULL,
  type VARCHAR(30) NOT NULL DEFAULT 'csv',
  webhook_url VARCHAR(1000) DEFAULT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'processing',
  total_contacts INT NOT NULL DEFAULT 0,
  completed_calls INT NOT NULL DEFAULT 0,
  connected_calls INT NOT NULL DEFAULT 0,
  total_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  max_attempts INT NOT NULL DEFAULT 3,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY campaigns_user_id_idx (user_id),
  KEY campaigns_agent_id_idx (agent_id),
  CONSTRAINT campaigns_user_id_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT campaigns_agent_id_fk FOREIGN KEY (agent_id) REFERENCES agents (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Calls: every dialed contact, whether from a campaign or an ad-hoc / API call ──
CREATE TABLE IF NOT EXISTS calls (
  id CHAR(36) NOT NULL,
  campaign_id CHAR(36) DEFAULT NULL,
  user_id CHAR(36) NOT NULL,
  agent_id CHAR(36) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  name VARCHAR(255) DEFAULT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'queued',
  duration INT NOT NULL DEFAULT 0,
  transcript LONGTEXT,
  summary TEXT,
  sentiment VARCHAR(50) DEFAULT NULL,
  cost DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  vistara_call_id VARCHAR(255) DEFAULT NULL,
  recording_url VARCHAR(1000) DEFAULT NULL,
  answers JSON DEFAULT NULL,
  metadata JSON DEFAULT NULL,
  reschedule_at VARCHAR(100) DEFAULT NULL,
  error_message VARCHAR(500) DEFAULT NULL,
  source VARCHAR(20) NOT NULL DEFAULT 'dashboard',
  attempt_number INT NOT NULL DEFAULT 1,
  idempotency_key VARCHAR(128) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY calls_campaign_id_idx (campaign_id),
  KEY calls_user_id_idx (user_id),
  KEY calls_agent_id_idx (agent_id),
  KEY calls_vistara_call_id_idx (vistara_call_id),
  KEY calls_status_idx (status),
  KEY calls_status_created_at_idx (status, created_at),
  KEY calls_status_reschedule_idx (status, reschedule_at),
  KEY calls_status_updated_idx (status, updated_at),
  KEY calls_campaign_status_idx (campaign_id, status),
  KEY calls_campaign_phone_idx (campaign_id, phone),
  KEY calls_user_created_idx (user_id, created_at),
  UNIQUE KEY calls_idempotency_key_unique (idempotency_key),
  CONSTRAINT calls_campaign_id_fk FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE,
  CONSTRAINT calls_user_id_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT calls_agent_id_fk FOREIGN KEY (agent_id) REFERENCES agents (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Wallet transactions: every credit/debit against a user's balance ──
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  type ENUM('credit','debit') NOT NULL,
  balance_after DECIMAL(12,2) NOT NULL,
  description VARCHAR(255) DEFAULT NULL,
  created_by CHAR(36) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY wallet_transactions_user_id_idx (user_id),
  KEY wallet_transactions_user_created_idx (user_id, created_at),
  CONSTRAINT wallet_transactions_user_id_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT wallet_transactions_created_by_fk FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── API Rate Limits: persistent per-user request counts per minute window per action ──
CREATE TABLE IF NOT EXISTS api_rate_limits (
  user_id CHAR(36) NOT NULL,
  window_start INT NOT NULL,
  action VARCHAR(32) NOT NULL DEFAULT 'default',
  request_count INT NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, window_start, action),
  KEY api_rate_limits_window_idx (window_start),
  CONSTRAINT api_rate_limits_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Webhook Delivery Logs: audit trail and retry records for campaign outcome webhooks ──
CREATE TABLE IF NOT EXISTS webhook_delivery_logs (
  id CHAR(36) NOT NULL,
  call_id CHAR(36) NOT NULL,
  campaign_id CHAR(36) NOT NULL,
  webhook_url VARCHAR(1000) NOT NULL,
  attempt TINYINT NOT NULL DEFAULT 1,
  status_code SMALLINT DEFAULT NULL,
  delivered TINYINT(1) NOT NULL DEFAULT 0,
  error_message VARCHAR(500) DEFAULT NULL,
  attempted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY wdl_call_id_idx (call_id),
  KEY wdl_campaign_id_idx (campaign_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
