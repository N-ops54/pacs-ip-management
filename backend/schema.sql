-- PACS IP Mapping MVP schema. Run once in each database (pacs_ip_dev and pacs_ip_prod).
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS roles (
  id SMALLSERIAL PRIMARY KEY,
  role_name VARCHAR(20) NOT NULL UNIQUE CHECK (role_name IN ('ADMIN', 'BME'))
);
INSERT INTO roles (role_name) VALUES ('ADMIN'), ('BME') ON CONFLICT (role_name) DO NOTHING;

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role_id SMALLINT NOT NULL REFERENCES roles(id),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pacs_modalities (
  id BIGSERIAL PRIMARY KEY,
  source_serial_no INTEGER,
  ae_title VARCHAR(128) NOT NULL UNIQUE,
  device_name VARCHAR(255) NOT NULL,
  pacs_ip INET NOT NULL,
  port INTEGER CHECK (port BETWEEN 1 AND 65535),
  description TEXT NOT NULL DEFAULT '',
  source_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One current submission per modality. Historical changes are retained below.
CREATE TABLE IF NOT EXISTS user_ip_submissions (
  id BIGSERIAL PRIMARY KEY,
  modality_id BIGINT NOT NULL UNIQUE REFERENCES pacs_modalities(id) ON DELETE CASCADE,
  submitted_ip INET NOT NULL,
  location VARCHAR(255),
  submitted_by BIGINT NOT NULL REFERENCES users(id),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_ip_submission_history (
  id BIGSERIAL PRIMARY KEY,
  modality_id BIGINT NOT NULL REFERENCES pacs_modalities(id) ON DELETE CASCADE,
  submitted_ip INET NOT NULL,
  location VARCHAR(255),
  submitted_by BIGINT NOT NULL REFERENCES users(id),
  action VARCHAR(10) NOT NULL CHECK (action IN ('INSERT', 'UPDATE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_modalities_ae_title ON pacs_modalities (ae_title);
CREATE INDEX IF NOT EXISTS idx_modalities_device_name ON pacs_modalities (device_name);
CREATE INDEX IF NOT EXISTS idx_submissions_submitted_by ON user_ip_submissions (submitted_by);
CREATE INDEX IF NOT EXISTS idx_submission_history_modality_created ON user_ip_submission_history (modality_id, created_at DESC);

CREATE OR REPLACE VIEW admin_modality_ip_status AS
SELECT
  m.id, m.source_serial_no, m.ae_title, m.device_name, m.description,
  m.pacs_ip::text AS pacs_ip, m.port,
  s.submitted_ip::text AS submitted_ip, s.location,
  u.username AS submitted_by,
  s.submitted_at, s.updated_at AS submission_updated_at,
  CASE
    WHEN s.id IS NULL THEN 'PENDING'
    WHEN m.pacs_ip = s.submitted_ip THEN 'MATCH'
    ELSE 'MISMATCH'
  END AS validation_status
FROM pacs_modalities m
LEFT JOIN user_ip_submissions s ON s.modality_id = m.id
LEFT JOIN users u ON u.id = s.submitted_by;
