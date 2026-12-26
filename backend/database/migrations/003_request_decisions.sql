ALTER TABLE accommodation_requests DROP CONSTRAINT IF EXISTS accommodation_requests_request_status_check;
ALTER TABLE accommodation_requests ALTER COLUMN request_status SET DEFAULT 'submitted';

UPDATE accommodation_requests
SET reviewer_note = CASE
      WHEN request_status = 'approved' AND reviewer_note = '' THEN 'Accepted under the previous request workflow.'
      WHEN request_status = 'rejected' AND reviewer_note = '' THEN 'Rejected under the previous request workflow.'
      WHEN request_status = 'cancelled' AND reviewer_note = '' THEN 'Previous workflow status: Cancelled.'
      WHEN request_status = 'cancelled' THEN reviewer_note || E'\nPrevious workflow status: Cancelled.'
      ELSE reviewer_note
    END,
    request_status = CASE
      WHEN request_status IN ('pending', 'in_review', 'under_review') THEN 'submitted'
      WHEN request_status = 'approved' THEN 'accepted'
      WHEN request_status = 'cancelled' THEN 'rejected'
      ELSE request_status
    END
WHERE request_status IN ('pending', 'in_review', 'under_review', 'approved', 'rejected', 'cancelled');

ALTER TABLE accommodation_requests ADD CONSTRAINT accommodation_requests_request_status_check
  CHECK (request_status IN ('submitted', 'accepted', 'rejected'));
