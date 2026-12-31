ALTER TABLE accommodation_requests
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

ALTER TABLE accommodation_requests
  ALTER COLUMN request_status SET DEFAULT 'submitted';

ALTER TABLE accommodation_requests DROP CONSTRAINT IF EXISTS accommodation_requests_request_status_check;

UPDATE accommodation_requests
SET request_status = CASE request_status
  WHEN 'pending' THEN 'submitted'
  WHEN 'in_review' THEN 'under_review'
  ELSE request_status
END
WHERE request_status IN ('pending', 'in_review');

ALTER TABLE accommodation_requests DROP CONSTRAINT IF EXISTS accommodation_requests_request_type_check;
ALTER TABLE accommodation_requests ADD CONSTRAINT accommodation_requests_request_type_check
  CHECK (request_type IN (
    'room_allocation', 'room_transfer', 'bed_change', 'roommate_change',
    'accommodation_letter', 'leave_permission', 'special_accommodation', 'general_support', 'other'
  ));

ALTER TABLE accommodation_requests ADD CONSTRAINT accommodation_requests_request_status_check
  CHECK (request_status IN ('submitted', 'accepted', 'under_review', 'approved', 'rejected', 'cancelled'));

CREATE UNIQUE INDEX IF NOT EXISTS accommodation_requests_idempotency_key_unique_idx
  ON accommodation_requests(student_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

ALTER TABLE system_notifications
  ADD COLUMN IF NOT EXISTS request_id BIGINT REFERENCES accommodation_requests(request_id) ON DELETE CASCADE;
