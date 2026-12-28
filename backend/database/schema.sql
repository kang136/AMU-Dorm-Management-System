-- Initial schema for the AMU Dormitory Management System.
-- Apply this file to a new, empty PostgreSQL database.

CREATE TABLE users (
  user_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username TEXT UNIQUE,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  notifications_enabled BOOLEAN NOT NULL DEFAULT true,
  profile_photo BYTEA,
  profile_photo_content_type TEXT CHECK (profile_photo_content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  role TEXT NOT NULL CHECK (role IN ('administrator', 'student', 'proctor', 'maintenance')),
  account_status TEXT NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'disabled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Email matching is case-insensitive. The API should also trim and normalize it.
CREATE UNIQUE INDEX users_email_lower_unique_idx ON users (lower(email));

CREATE TABLE students (
  student_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT UNIQUE REFERENCES users(user_id) ON DELETE SET NULL,
  student_number TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  sex TEXT NOT NULL DEFAULT 'other' CHECK (sex IN ('male', 'female', 'other')),
  department TEXT NOT NULL,
  year_of_study SMALLINT CHECK (year_of_study BETWEEN 1 AND 12),
  batch TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  student_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (student_status IN ('active', 'pending', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE dormitories (
  dormitory_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  campus TEXT NOT NULL,
  gender_policy TEXT NOT NULL DEFAULT 'mixed' CHECK (gender_policy IN ('male', 'female', 'mixed')),
  dormitory_status TEXT NOT NULL DEFAULT 'open'
    CHECK (dormitory_status IN ('open', 'temporarily_closed')),
    is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE dormitory_proctors (
  dormitory_id BIGINT NOT NULL REFERENCES dormitories(dormitory_id) ON DELETE RESTRICT,
  user_id BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (dormitory_id, user_id)
);

CREATE INDEX dormitory_proctors_user_idx ON dormitory_proctors(user_id);
CREATE UNIQUE INDEX dormitory_proctors_one_block_per_proctor_idx ON dormitory_proctors(user_id);

CREATE TABLE maintenance_staff_blocks (
  user_id BIGINT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  dormitory_id BIGINT NOT NULL REFERENCES dormitories(dormitory_id) ON DELETE RESTRICT,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, dormitory_id)
);
CREATE INDEX maintenance_staff_blocks_dormitory_idx ON maintenance_staff_blocks(dormitory_id);

CREATE TABLE rooms (
  room_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dormitory_id BIGINT NOT NULL REFERENCES dormitories(dormitory_id) ON DELETE RESTRICT,
  room_number TEXT NOT NULL,
  floor_number SMALLINT NOT NULL CHECK (floor_number >= 0),
  room_status TEXT NOT NULL DEFAULT 'active'
    CHECK (room_status IN ('active', 'maintenance', 'closed')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (dormitory_id, room_number)
);

CREATE TABLE beds (
  bed_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id BIGINT NOT NULL REFERENCES rooms(room_id) ON DELETE RESTRICT,
  bed_label TEXT NOT NULL,
  bed_status TEXT NOT NULL DEFAULT 'active'
    CHECK (bed_status IN ('active', 'maintenance', 'retired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (room_id, bed_label)
);

CREATE TABLE allocations (
  allocation_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(student_id) ON DELETE RESTRICT,
  bed_id BIGINT NOT NULL REFERENCES beds(bed_id) ON DELETE RESTRICT,
  allocation_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (allocation_status IN ('pending', 'active', 'ended', 'cancelled')),
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  allocated_by_user_id BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR end_date >= start_date)
);

-- Prevent double occupancy and multiple current rooms for a student.
CREATE UNIQUE INDEX allocations_one_active_per_student_idx
  ON allocations(student_id) WHERE allocation_status = 'active';
CREATE UNIQUE INDEX allocations_one_active_per_bed_idx
  ON allocations(bed_id) WHERE allocation_status = 'active';
CREATE INDEX allocations_student_idx ON allocations(student_id);
CREATE INDEX allocations_bed_idx ON allocations(bed_id);

CREATE TABLE accommodation_requests (
  request_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(student_id) ON DELETE RESTRICT,
  request_type TEXT NOT NULL
    CHECK (request_type IN ('room_allocation', 'room_transfer', 'bed_change', 'roommate_change',
      'accommodation_letter', 'leave_permission', 'special_accommodation', 'general_support', 'other')),
  details TEXT NOT NULL,
  request_status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (request_status IN ('submitted', 'accepted', 'rejected')),
  reviewer_note TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT,
  reviewed_by_user_id BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX accommodation_requests_student_idx ON accommodation_requests(student_id);
CREATE INDEX accommodation_requests_status_created_idx
  ON accommodation_requests(request_status, created_at DESC);
CREATE UNIQUE INDEX accommodation_requests_idempotency_key_unique_idx
  ON accommodation_requests(student_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE complaints (
  complaint_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(student_id) ON DELETE RESTRICT,
  room_id BIGINT REFERENCES rooms(room_id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT 'Dormitory complaint',
  category TEXT NOT NULL,
  details TEXT NOT NULL,
  complaint_status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (complaint_status IN ('submitted', 'under_review', 'resolved', 'rejected')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  rejection_reason TEXT NOT NULL DEFAULT '',
  verified_by_user_id BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  idempotency_key TEXT,
  assigned_to_user_id BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
  work_performed TEXT NOT NULL DEFAULT '',
  resolution_note TEXT NOT NULL DEFAULT '',
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX complaints_student_idx ON complaints(student_id);
CREATE INDEX complaints_room_idx ON complaints(room_id);
CREATE INDEX complaints_status_created_idx ON complaints(complaint_status, created_at DESC);
CREATE UNIQUE INDEX complaints_idempotency_key_unique_idx ON complaints(idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE complaint_attachments (
  attachment_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  complaint_id BIGINT NOT NULL UNIQUE REFERENCES complaints(complaint_id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  file_data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE attendance_records (
  attendance_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(student_id) ON DELETE RESTRICT,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  attendance_status TEXT NOT NULL CHECK (attendance_status IN ('present', 'absent')),
  recorded_by_user_id BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, attendance_date)
);

CREATE INDEX attendance_date_idx ON attendance_records(attendance_date DESC);

CREATE TABLE room_inspections (
  inspection_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id BIGINT NOT NULL REFERENCES rooms(room_id) ON DELETE RESTRICT,
  inspected_by_user_id BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
  inspection_status TEXT NOT NULL
    CHECK (inspection_status IN ('good', 'needs_attention', 'cleaning')),
  notes TEXT NOT NULL DEFAULT '',
  inspected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX room_inspections_room_date_idx ON room_inspections(room_id, inspected_at DESC);

CREATE TABLE maintenance_jobs (
  maintenance_job_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id BIGINT REFERENCES rooms(room_id) ON DELETE SET NULL,
  complaint_id BIGINT REFERENCES complaints(complaint_id) ON DELETE SET NULL,
  requested_by_student_id BIGINT REFERENCES students(student_id) ON DELETE SET NULL,
  issue TEXT NOT NULL,
  location_note TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  job_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (job_status IN ('pending', 'assigned', 'in_progress', 'completed', 'cancelled')),
  assigned_to_user_id BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
  reported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  completion_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX maintenance_jobs_status_priority_idx ON maintenance_jobs(job_status, priority);
CREATE INDEX maintenance_jobs_room_idx ON maintenance_jobs(room_id);
CREATE INDEX maintenance_jobs_assignee_idx ON maintenance_jobs(assigned_to_user_id);

CREATE UNIQUE INDEX maintenance_jobs_complaint_unique_idx
  ON maintenance_jobs(complaint_id) WHERE complaint_id IS NOT NULL;

CREATE TABLE system_notifications (
  notification_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  complaint_id BIGINT REFERENCES complaints(complaint_id) ON DELETE CASCADE,
  request_id BIGINT REFERENCES accommodation_requests(request_id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL,
  message TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX system_notifications_user_created_idx
  ON system_notifications(user_id, created_at DESC);
