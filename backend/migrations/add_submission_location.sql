-- Add BME-managed location metadata without changing PACS reference records.
ALTER TABLE user_ip_submissions
  ADD COLUMN IF NOT EXISTS location VARCHAR(255);

-- Keep the location captured with each historical IP submission version.
ALTER TABLE user_ip_submission_history
  ADD COLUMN IF NOT EXISTS location VARCHAR(255);
