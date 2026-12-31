ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_photo BYTEA;
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_photo_content_type TEXT;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_profile_photo_content_type_check;
ALTER TABLE users ADD CONSTRAINT users_profile_photo_content_type_check
  CHECK (profile_photo_content_type IS NULL OR profile_photo_content_type IN ('image/jpeg', 'image/png', 'image/webp'));

UPDATE users
SET username = lower(split_part(email, '@', 1))
WHERE username IS NULL AND role IN ('administrator', 'proctor', 'maintenance');
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique_idx
  ON users (lower(username)) WHERE username IS NOT NULL;

UPDATE dormitories SET gender_policy = 'male', updated_at = now() WHERE code = 'A';
UPDATE dormitories SET gender_policy = 'female', updated_at = now() WHERE code = 'B';

ALTER TABLE dormitories ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false;
UPDATE dormitories d SET is_archived = true, updated_at = now()
WHERE d.code = 'C' AND d.name = 'Block C' AND d.campus = 'North Campus' AND d.is_archived = false
  AND NOT EXISTS (
    SELECT 1 FROM rooms r JOIN beds b ON b.room_id = r.room_id
    JOIN allocations a ON a.bed_id = b.bed_id
    WHERE r.dormitory_id = d.dormitory_id AND a.allocation_status = 'active'
  )
  AND NOT EXISTS (
    SELECT 1 FROM complaints c JOIN rooms r ON r.room_id = c.room_id
    WHERE r.dormitory_id = d.dormitory_id AND c.complaint_status IN ('submitted', 'under_review')
  )
  AND NOT EXISTS (
    SELECT 1 FROM maintenance_jobs mj JOIN rooms r ON r.room_id = mj.room_id
    WHERE r.dormitory_id = d.dormitory_id AND mj.job_status NOT IN ('completed', 'cancelled')
  );

WITH ranked AS (
  SELECT ctid, row_number() OVER (PARTITION BY user_id ORDER BY assigned_at, dormitory_id) AS position
  FROM dormitory_proctors
)
DELETE FROM dormitory_proctors dp USING ranked
WHERE dp.ctid = ranked.ctid AND ranked.position > 1;
CREATE UNIQUE INDEX IF NOT EXISTS dormitory_proctors_one_block_per_proctor_idx
  ON dormitory_proctors(user_id);

CREATE TABLE IF NOT EXISTS maintenance_staff_blocks (
  user_id BIGINT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  dormitory_id BIGINT NOT NULL REFERENCES dormitories(dormitory_id) ON DELETE RESTRICT,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, dormitory_id)
);
CREATE INDEX IF NOT EXISTS maintenance_staff_blocks_dormitory_idx
  ON maintenance_staff_blocks(dormitory_id);

ALTER TABLE complaints ADD COLUMN IF NOT EXISTS assigned_to_user_id BIGINT REFERENCES users(user_id) ON DELETE SET NULL;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS work_performed TEXT NOT NULL DEFAULT '';

INSERT INTO maintenance_staff_blocks (user_id, dormitory_id)
SELECT u.user_id, d.dormitory_id
FROM users u CROSS JOIN dormitories d
WHERE u.role = 'maintenance' AND d.code IN ('A', 'B')
  AND lower(u.email) = 'maintenance@amu.edu.et'
ON CONFLICT DO NOTHING;

UPDATE complaints c SET assigned_to_user_id = eligible.user_id, updated_at = now()
FROM rooms r,
LATERAL (
  SELECT msb.user_id
  FROM maintenance_staff_blocks msb JOIN users u ON u.user_id = msb.user_id
  WHERE msb.dormitory_id = r.dormitory_id AND u.role = 'maintenance' AND u.account_status = 'active'
  ORDER BY msb.assigned_at, msb.user_id LIMIT 1
) eligible
WHERE c.room_id = r.room_id AND c.verified_by_user_id IS NOT NULL
  AND c.complaint_status IN ('under_review', 'resolved') AND c.assigned_to_user_id IS NULL;

UPDATE maintenance_jobs mj SET assigned_to_user_id = c.assigned_to_user_id, updated_at = now()
FROM complaints c
WHERE mj.complaint_id = c.complaint_id AND mj.assigned_to_user_id IS NULL
  AND c.assigned_to_user_id IS NOT NULL;
