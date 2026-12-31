ALTER TABLE students
  ADD COLUMN IF NOT EXISTS sex TEXT NOT NULL DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS batch TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
ALTER TABLE students DROP CONSTRAINT IF EXISTS students_sex_check;
ALTER TABLE students ADD CONSTRAINT students_sex_check CHECK (sex IN ('male', 'female', 'other'));

ALTER TABLE dormitories ADD COLUMN IF NOT EXISTS gender_policy TEXT NOT NULL DEFAULT 'mixed';
ALTER TABLE dormitories DROP CONSTRAINT IF EXISTS dormitories_gender_policy_check;
ALTER TABLE dormitories ADD CONSTRAINT dormitories_gender_policy_check
  CHECK (gender_policy IN ('male', 'female', 'mixed'));

ALTER TABLE complaints
  ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT 'Dormitory complaint',
  ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS verified_by_user_id BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

UPDATE complaints SET complaint_status = 'under_review' WHERE complaint_status = 'referred';
UPDATE complaints
SET complaint_status = 'rejected', rejection_reason = 'Withdrawn by the student before review.'
WHERE complaint_status = 'withdrawn';
ALTER TABLE complaints DROP CONSTRAINT IF EXISTS complaints_complaint_status_check;
ALTER TABLE complaints ADD CONSTRAINT complaints_complaint_status_check
  CHECK (complaint_status IN ('submitted', 'under_review', 'resolved', 'rejected'));
ALTER TABLE complaints DROP CONSTRAINT IF EXISTS complaints_priority_check;
ALTER TABLE complaints ADD CONSTRAINT complaints_priority_check
  CHECK (priority IN ('low', 'medium', 'high', 'urgent'));
CREATE UNIQUE INDEX IF NOT EXISTS complaints_idempotency_key_unique_idx
  ON complaints(idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS complaint_attachments (
  attachment_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  complaint_id BIGINT NOT NULL UNIQUE REFERENCES complaints(complaint_id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  file_data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE maintenance_jobs ADD COLUMN IF NOT EXISTS completion_note TEXT NOT NULL DEFAULT '';
ALTER TABLE maintenance_jobs DROP CONSTRAINT IF EXISTS maintenance_jobs_priority_check;
ALTER TABLE maintenance_jobs ADD CONSTRAINT maintenance_jobs_priority_check
  CHECK (priority IN ('low', 'medium', 'high', 'urgent'));
CREATE UNIQUE INDEX IF NOT EXISTS maintenance_jobs_complaint_unique_idx
  ON maintenance_jobs(complaint_id) WHERE complaint_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS system_notifications (
  notification_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  complaint_id BIGINT REFERENCES complaints(complaint_id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL,
  message TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS system_notifications_user_created_idx
  ON system_notifications(user_id, created_at DESC);
