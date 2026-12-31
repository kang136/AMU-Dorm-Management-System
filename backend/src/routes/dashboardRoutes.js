import { Router } from "express";
import { pool, revokeUserSessions } from "../config/db.js";
import { createComplaintRouter } from "./complaintRoutes.js";
import { createAccountRouter } from "./accountRoutes.js";

function paddedId(prefix, value) {
  return `${prefix}${String(value).padStart(3, "0")}`;
}

function titleCase(value) {
  const raw = String(value || "");
  const display = {
    accommodation_letter: "Accommodation letter",
    accepted: "Accepted",
    bed_change: "Bed change",
    general_support: "General support",
    in_review: "In Review",
    in_progress: "In Progress",
    leave_permission: "Leave / clearance permission",
    needs_attention: "Needs attention",
    other: "Other",
    rejected: "Rejected",
    roommate_change: "Roommate change",
    room_allocation: "New room allocation",
    room_transfer: "Room transfer",
    special_accommodation: "Special accommodation",
    submitted: "Submitted",
    temporarily_closed: "Temporarily closed",
    under_review: "Under Review",
  };
  if (display[raw]) return display[raw];
  return raw
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function token(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replaceAll(" ", "_");
}

function fail(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

function roleIs(user, ...roles) {
  return roles.includes(user.role);
}

function numberFromDisplayId(value, prefix) {
  const match = String(value).match(new RegExp(`^${prefix}(\\d+)$`, "i"));
  return match ? Number(match[1]) : null;
}

const allowedRequestTypes = new Set([
  "room_allocation",
  "room_transfer",
  "bed_change",
  "roommate_change",
  "accommodation_letter",
  "leave_permission",
  "special_accommodation",
  "general_support",
  "other",
]);

function mapRequestRow(row, includeStudent = false) {
  return {
    id: paddedId("REQ", row.request_id),
    ...(includeStudent
      ? {
        student: row.full_name,
        studentId: row.student_number,
        room: row.room_code || "Not allocated",
      }
      : {}),
    type: titleCase(row.request_type),
    details: row.details,
    submitted: new Date(row.created_at).toISOString().slice(0, 10),
    status: titleCase(row.request_status),
    response: row.reviewer_note || "",
  };
}

async function findStudentId(value) {
  const result = await pool.query(
    `SELECT student_id FROM students WHERE student_number = $1 OR lower(full_name) = lower($1) LIMIT 1`,
    [String(value || "").trim()],
  );
  return result.rows[0]?.student_id || null;
}

async function findRoomId(value) {
  const result = await pool.query(
    `SELECT r.room_id FROM rooms r JOIN dormitories d ON d.dormitory_id = r.dormitory_id
     WHERE d.code || '-' || r.room_number = $1 OR r.room_number = $1 LIMIT 1`,
    [String(value || "").trim()],
  );
  return result.rows[0]?.room_id || null;
}

async function findBedId(roomValue, bedValue) {
  const result = await pool.query(
    `SELECT b.bed_id FROM beds b JOIN rooms r ON r.room_id = b.room_id JOIN dormitories d ON d.dormitory_id = r.dormitory_id
     WHERE (d.code || '-' || r.room_number = $1 OR r.room_number = $1) AND b.bed_label = $2 AND b.bed_status = 'active'`,
    [String(roomValue || "").trim(), String(bedValue || "").trim()],
  );
  return result.rows[0]?.bed_id || null;
}

function mapStudent(row) {
  return {
    id: row.student_number,
    name: row.full_name,
    sex: row.sex || "other",
    department: row.department,
    year: row.year_of_study == null ? "" : String(row.year_of_study),
    batch: row.batch || "",
    phone: row.phone || "",
    room: row.room_code || "Not allocated",
    block: row.block_code || "—",
    floor: row.floor_number == null ? "—" : String(row.floor_number),
    dormitory: row.dormitory_name || "Not allocated",
    status: titleCase(row.student_status),
    accountStatus:
      row.account_status || (row.user_id ? "Active" : "No account"),
  };
}

async function loadAdministratorData() {
  const [students, dormitories, rooms, allocations] = await Promise.all([
    pool.query(`SELECT s.*, u.account_status, u.email AS account_email, d.code || '-' || r.room_number AS room_code,
        d.code AS block_code, d.name AS dormitory_name, r.floor_number
      FROM students s
      LEFT JOIN users u ON u.user_id = s.user_id
      LEFT JOIN allocations a ON a.student_id = s.student_id AND a.allocation_status = 'active'
      LEFT JOIN beds b ON b.bed_id = a.bed_id
      LEFT JOIN rooms r ON r.room_id = b.room_id
      LEFT JOIN dormitories d ON d.dormitory_id = r.dormitory_id
      ORDER BY lower(s.full_name), s.student_number`),
    pool.query(`SELECT d.dormitory_id, d.code, d.name, d.campus, d.dormitory_status, d.gender_policy, d.is_archived,
      COUNT(rs.room_id) AS room_count, COUNT(DISTINCT rs.floor_number) AS floor_count,
      COALESCE(SUM(rs.capacity), 0) AS capacity, COALESCE(SUM(rs.occupied), 0) AS occupied,
      COUNT(rs.room_id) FILTER (WHERE rs.room_status = 'active' AND rs.capacity > rs.occupied AND rs.capacity > 0) AS available_dormitories,
      COUNT(rs.room_id) FILTER (WHERE rs.room_status = 'active' AND rs.capacity > 0 AND rs.occupied >= rs.capacity) AS full_dormitories,
      COUNT(rs.room_id) FILTER (WHERE rs.room_status = 'maintenance') AS maintenance_dormitories,
      (SELECT u.display_name FROM dormitory_proctors dp JOIN users u ON u.user_id = dp.user_id WHERE dp.dormitory_id = d.dormitory_id ORDER BY dp.assigned_at LIMIT 1) AS supervisor
      FROM dormitories d LEFT JOIN (
        SELECT r.room_id, r.dormitory_id, r.floor_number, r.room_status,
          COUNT(b.bed_id) FILTER (WHERE b.bed_status = 'active') AS capacity,
          COUNT(b.bed_id) FILTER (WHERE b.bed_status = 'active' AND a.allocation_status = 'active') AS occupied
        FROM rooms r LEFT JOIN beds b ON b.room_id = r.room_id
        LEFT JOIN allocations a ON a.bed_id = b.bed_id AND a.allocation_status = 'active'
        GROUP BY r.room_id, r.dormitory_id, r.floor_number, r.room_status
      ) rs ON rs.dormitory_id = d.dormitory_id
      WHERE d.is_archived = false
      GROUP BY d.dormitory_id, d.code, d.name, d.campus, d.dormitory_status, d.gender_policy, d.is_archived
      ORDER BY d.code`),
    pool.query(`SELECT d.code, d.name AS dormitory_name, d.is_archived, r.room_number, r.floor_number, r.room_status,
      count(b.bed_id) FILTER (WHERE b.bed_status = 'active') AS beds,
      count(b.bed_id) FILTER (WHERE b.bed_status = 'active' AND a.allocation_status = 'active') AS occupied
      FROM rooms r JOIN dormitories d ON d.dormitory_id = r.dormitory_id
      LEFT JOIN beds b ON b.room_id = r.room_id
      LEFT JOIN allocations a ON a.bed_id = b.bed_id AND a.allocation_status = 'active'
      WHERE d.is_archived = false
      GROUP BY d.code, d.name, d.is_archived, r.room_number, r.floor_number, r.room_status
      ORDER BY d.code, r.room_number`),
    pool.query(`SELECT a.allocation_id, s.full_name, s.student_number, d.code || '-' || r.room_number AS room_code,
      b.bed_label, a.allocation_status, a.start_date
      FROM allocations a JOIN students s ON s.student_id = a.student_id
      JOIN beds b ON b.bed_id = a.bed_id JOIN rooms r ON r.room_id = b.room_id
      JOIN dormitories d ON d.dormitory_id = r.dormitory_id
      WHERE d.is_archived = false
      ORDER BY a.created_at DESC`),
  ]);

  return {
    Students: students.rows.map((row) => ({
      ...mapStudent(row),
      email: row.account_email || "",
    })),
    Dormitories: dormitories.rows.map((row) => ({
      id: row.code,
      name: row.name,
      location: row.campus,
      blocks: row.code,
      genderPolicy: titleCase(row.gender_policy),
      capacity: String(row.capacity),
      occupied: String(row.occupied),
      freeBeds: String(
        Math.max(0, Number(row.capacity) - Number(row.occupied)),
      ),
      occupancyPercent: Number(row.capacity)
        ? Number(
          ((100 * Number(row.occupied)) / Number(row.capacity)).toFixed(1),
        )
        : 0,
      dormitoryCount: String(row.room_count),
      floorCount: String(row.floor_count),
      availableDormitories: String(row.available_dormitories),
      fullDormitories: String(row.full_dormitories),
      maintenanceDormitories: String(row.maintenance_dormitories),
      supervisor: row.supervisor || "Unassigned",
      archived: row.is_archived,
      status: row.is_archived ? "Archived" : titleCase(row.dormitory_status),
    })),
    Rooms: rooms.rows.map((row) => {
      const beds = Number(row.beds);
      const occupied = Number(row.occupied);
      const state =
        row.room_status === "maintenance"
          ? "Under maintenance"
          : row.room_status === "closed"
            ? "Closed"
            : beds > 0 && beds === occupied
              ? "Full"
              : "Available";
      return {
        id: `${row.code}-${row.room_number}`,
        roomNumber: row.room_number,
        block: row.code,
        archived: row.is_archived,
        dormitory: row.dormitory_name,
        floor: String(row.floor_number),
        floorName:
          [
            "Ground Floor (G)",
            "First Floor (F1)",
            "Second Floor (F2)",
            "Third Floor (F3)",
          ][Number(row.floor_number)] || `Floor ${row.floor_number}`,
        beds: String(beds),
        occupied: String(occupied),
        freeBeds: String(Math.max(0, beds - occupied)),
        status: state,
      };
    }),
    Allocations: allocations.rows.map((row) => ({
      id: paddedId("AL", row.allocation_id),
      student: row.full_name,
      studentId: row.student_number,
      room: row.room_code,
      bed: row.bed_label,
      status: titleCase(row.allocation_status),
      allocated: String(row.start_date).slice(0, 10),
    })),
  };
}

async function loadStudentData(studentId) {
  if (!studentId) return { Requests: [], Complaints: [] };
  const [requests, complaints, profile] = await Promise.all([
    pool.query(
      `SELECT request_id, request_type, details, request_status, reviewer_note, created_at
      FROM accommodation_requests WHERE student_id = $1 ORDER BY created_at DESC`,
      [studentId],
    ),
    pool.query(
      `SELECT complaint_id, title, category, details, complaint_status, priority,
      rejection_reason, resolution_note, created_at
      FROM complaints WHERE student_id = $1 ORDER BY created_at DESC`,
      [studentId],
    ),
    pool.query(
      `SELECT s.student_number, s.full_name, s.sex, s.department, s.year_of_study,
      s.batch, s.phone, d.name AS dormitory, d.campus, d.code || '-' || r.room_number AS room,
      r.floor_number, b.bed_label
      FROM students s
      LEFT JOIN allocations a ON a.student_id = s.student_id AND a.allocation_status = 'active'
      LEFT JOIN beds b ON b.bed_id = a.bed_id
      LEFT JOIN rooms r ON r.room_id = b.room_id
      LEFT JOIN dormitories d ON d.dormitory_id = r.dormitory_id
      WHERE s.student_id = $1`,
      [studentId],
    ),
  ]);
  return {
    Profile: profile.rows[0]
      ? {
        studentNumber: profile.rows[0].student_number,
        name: profile.rows[0].full_name,
        sex: profile.rows[0].sex,
        department: profile.rows[0].department,
        yearOfStudy: profile.rows[0].year_of_study,
        batch: profile.rows[0].batch,
        phone: profile.rows[0].phone,
        dormitory: profile.rows[0].dormitory || "Not allocated",
        campus: profile.rows[0].campus || "",
        room: profile.rows[0].room || "Not allocated",
        floor: profile.rows[0].floor_number ?? "",
        bed: profile.rows[0].bed_label || "",
      }
      : null,
    Requests: requests.rows.map((row) => mapRequestRow(row)),
    Complaints: complaints.rows.map((row) => ({
      id: paddedId("CMP", row.complaint_id),
      title: row.title,
      category: row.category,
      details: row.details,
      submitted: new Date(row.created_at).toISOString().slice(0, 10),
      status: titleCase(row.complaint_status),
      priority: titleCase(row.priority),
      rejectionReason: row.rejection_reason,
      maintenanceNote: row.resolution_note,
    })),
  };
}

async function loadProctorRequests(userId) {
  const result = await pool.query(
    `SELECT ar.request_id, ar.request_type, ar.details, ar.request_status,
      ar.reviewer_note, ar.created_at, s.full_name, s.student_number,
      COALESCE(current_room.room_code, 'Not allocated') AS room_code
    FROM accommodation_requests ar JOIN students s ON s.student_id = ar.student_id
    LEFT JOIN LATERAL (
      SELECT d.code || '-' || r.room_number AS room_code
      FROM allocations a JOIN beds b ON b.bed_id = a.bed_id
      JOIN rooms r ON r.room_id = b.room_id JOIN dormitories d ON d.dormitory_id = r.dormitory_id
      WHERE a.student_id = ar.student_id AND a.allocation_status = 'active'
      ORDER BY a.created_at DESC LIMIT 1
    ) current_room ON true
    WHERE ar.request_status IN ('submitted', 'accepted', 'rejected') AND (
      EXISTS (
      SELECT 1 FROM allocations a JOIN beds b ON b.bed_id = a.bed_id
      JOIN rooms r ON r.room_id = b.room_id
      JOIN dormitory_proctors dp ON dp.dormitory_id = r.dormitory_id
      WHERE a.student_id = ar.student_id AND a.allocation_status = 'active' AND dp.user_id = $1
      ) OR NOT EXISTS (
      SELECT 1 FROM allocations a JOIN beds b ON b.bed_id = a.bed_id
      JOIN rooms r ON r.room_id = b.room_id
      JOIN dormitory_proctors dp ON dp.dormitory_id = r.dormitory_id
      WHERE a.student_id = ar.student_id AND a.allocation_status = 'active'
      )
    )
    ORDER BY ar.created_at DESC`,
    [userId],
  );
  return result.rows.map((row) => mapRequestRow(row, true));
}

async function loadProctorData(userId) {
  const [students, rooms, complaints, requests, assignedDormitories] =
    await Promise.all([
      pool.query(
        `SELECT s.student_number, s.full_name, s.sex, s.department, s.year_of_study, s.batch, s.phone,
      d.code AS block_code, d.name AS dormitory_name, r.floor_number, d.code || '-' || r.room_number AS room_code,
      COALESCE(ar.attendance_status, 'absent') AS attendance_status, u.account_status
      FROM dormitory_proctors dp JOIN rooms r ON r.dormitory_id = dp.dormitory_id
      JOIN dormitories d ON d.dormitory_id = r.dormitory_id
      JOIN beds b ON b.room_id = r.room_id
      JOIN allocations al ON al.bed_id = b.bed_id AND al.allocation_status = 'active'
      JOIN students s ON s.student_id = al.student_id
      LEFT JOIN users u ON u.user_id = s.user_id
      LEFT JOIN attendance_records ar ON ar.student_id = s.student_id AND ar.attendance_date = CURRENT_DATE
      WHERE dp.user_id = $1 ORDER BY lower(s.full_name), s.student_number`,
        [userId],
      ),
      pool.query(
        `SELECT d.code, r.room_number,
      count(b.bed_id) FILTER (WHERE b.bed_status = 'active') AS capacity,
      count(b.bed_id) FILTER (WHERE b.bed_status = 'active' AND al.allocation_status = 'active') AS occupants,
      latest.inspection_status, latest.notes
      FROM dormitory_proctors dp JOIN rooms r ON r.dormitory_id = dp.dormitory_id
      JOIN dormitories d ON d.dormitory_id = r.dormitory_id
      LEFT JOIN beds b ON b.room_id = r.room_id
      LEFT JOIN allocations al ON al.bed_id = b.bed_id AND al.allocation_status = 'active'
      LEFT JOIN LATERAL (
        SELECT inspection_status, notes FROM room_inspections ri
        WHERE ri.room_id = r.room_id ORDER BY ri.inspected_at DESC LIMIT 1
      ) latest ON true
      WHERE dp.user_id = $1
      GROUP BY d.code, r.room_number, latest.inspection_status, latest.notes
      ORDER BY d.code, r.room_number`,
        [userId],
      ),
      pool.query(
        `SELECT c.complaint_id, s.full_name, d.code || '-' || r.room_number AS room_code,
      c.title, c.category, c.details, c.priority, c.complaint_status, c.created_at
      FROM dormitory_proctors dp JOIN rooms r ON r.dormitory_id = dp.dormitory_id
      JOIN dormitories d ON d.dormitory_id = r.dormitory_id
      JOIN complaints c ON c.room_id = r.room_id
      JOIN students s ON s.student_id = c.student_id
      WHERE dp.user_id = $1 ORDER BY c.created_at DESC`,
        [userId],
      ),
      loadProctorRequests(userId),
      pool.query(
        `SELECT DISTINCT d.code, d.name, d.campus
      FROM dormitory_proctors dp JOIN dormitories d ON d.dormitory_id = dp.dormitory_id
      WHERE dp.user_id = $1 ORDER BY d.code`,
        [userId],
      ),
    ]);
  return {
    AssignedDormitories: assignedDormitories.rows.map(
      (row) => `${row.code} · ${row.name}`,
    ),
    Students: students.rows.map((row) => ({
      id: row.student_number,
      name: row.full_name,
      sex: row.sex,
      department: row.department,
      year: row.year_of_study == null ? "" : String(row.year_of_study),
      batch: row.batch || "",
      phone: row.phone || "",
      block: row.block_code,
      dormitory: row.dormitory_name,
      floor: String(row.floor_number),
      room: row.room_code,
      accountStatus: titleCase(row.account_status || "no account"),
      attendance: titleCase(row.attendance_status),
    })),
    Rooms: rooms.rows.map((row) => ({
      id: `${row.code}-${row.room_number}`,
      room: `${row.code}-${row.room_number}`,
      occupants: String(row.occupants),
      capacity: String(row.capacity),
      inspection: titleCase(row.inspection_status || "good"),
      notes: row.notes || "",
    })),
    Complaints: complaints.rows.map((row) => ({
      id: paddedId("CMP", row.complaint_id),
      student: row.full_name,
      room: row.room_code,
      title: row.title,
      category: row.category,
      issue: row.details,
      priority: titleCase(row.priority),
      reported: new Date(row.created_at).toISOString().slice(0, 10),
      status: titleCase(row.complaint_status),
    })),
    Requests: requests,
  };
}

async function loadMaintenanceData(userId) {
  const result = await pool.query(
    `SELECT c.complaint_id, c.title AS issue, c.details, c.category,
    d.code || '-' || r.room_number AS room_code, d.code AS block, d.name AS dormitory,
    r.floor_number, r.room_number, c.priority, c.complaint_status, c.work_performed, c.resolution_note,
    c.created_at AS reported_at, c.resolved_at, s.full_name AS student_name, u.display_name AS assigned_to
    FROM complaints c
    JOIN students s ON s.student_id = c.student_id
    LEFT JOIN rooms r ON r.room_id = c.room_id
    LEFT JOIN dormitories d ON d.dormitory_id = r.dormitory_id
    LEFT JOIN users u ON u.user_id = c.assigned_to_user_id
    WHERE c.verified_by_user_id IS NOT NULL AND c.complaint_status IN ('under_review', 'resolved')
      AND c.assigned_to_user_id = $1 AND EXISTS (
        SELECT 1 FROM maintenance_staff_blocks msb
        WHERE msb.user_id = $1 AND msb.dormitory_id = r.dormitory_id
      )
    ORDER BY c.created_at DESC`,
    [userId],
  );
  const jobs = result.rows.map((row) => ({
    id: paddedId("CMP", row.complaint_id),
    issue: row.issue,
    details: row.details,
    category: row.category,
    location: row.room_code || "Not allocated",
    block: row.block || "—",
    dormitory: row.dormitory || "—",
    floor: row.floor_number == null ? "—" : String(row.floor_number),
    room: row.room_number || "—",
    workPerformed: row.work_performed || "",
    completionNote: row.resolution_note || "",
    completed: row.resolved_at
      ? new Date(row.resolved_at).toISOString().slice(0, 10)
      : "",
    priority: titleCase(row.priority),
    assignedTo: row.assigned_to || "Maintenance Staff",
    status: titleCase(row.complaint_status),
    reported: new Date(row.reported_at).toISOString().slice(0, 10),
    student: row.student_name || "Staff report",
    submitted: new Date(row.reported_at).toISOString().slice(0, 10),
  }));
  return { Maintenance: jobs };
}

async function createRecord(req, res) {
  const { role, userId } = req.session.user;
  const section = req.params.section;
  const body = req.body || {};
  if (section === "Requests") {
    return fail(
      res,
      403,
      "USE_REQUEST_WORKFLOW",
      "Use the student request form or the Proctor request review page.",
    );
  }

  if (section === "Students" && roleIs(req.session.user, "administrator")) {
    return fail(
      res,
      400,
      "USE_STUDENT_REGISTRATION",
      "Use the student registration form so the account, password, and room allocation are created together.",
    );
  }

  if (section === "Dormitories" && roleIs(req.session.user, "administrator")) {
    const name = String(body.name || "").trim();
    const campus = String(body.location || "").trim();
    const code = String(body.blocks || "")
      .trim()
      .toUpperCase();
    if (!name || !campus || !code)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Name, campus, and block code are required.",
      );
    await pool.query(
      `INSERT INTO dormitories (code, name, campus, gender_policy, dormitory_status) VALUES ($1, $2, $3, $4, $5)`,
      [
        code,
        name,
        campus,
        token(body.genderPolicy || "mixed"),
        token(body.status || "open"),
      ],
    );
    return res.status(201).json({ ok: true, id: code });
  }

  if (section === "Rooms" && roleIs(req.session.user, "administrator")) {
    const roomNumber = String(body.roomNumber || "").trim();
    const dormitoryName = String(body.dormitory || "").trim();
    const dormitory = await pool.query(
      `SELECT dormitory_id, code FROM dormitories WHERE is_archived = false AND (lower(name) = lower($1) OR lower(code) = lower($1)) LIMIT 1`,
      [dormitoryName],
    );
    if (!dormitory.rows[0] || !roomNumber)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Choose a dormitory and enter a room number.",
      );
    const bedCount = Math.max(1, Math.min(12, Number(body.beds || 1)));
    if (Number(body.occupied || 0) > 0)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "New rooms start with no occupied beds. Create an allocation after adding the room.",
      );
    const inserted = await pool.query(
      `INSERT INTO rooms (dormitory_id, room_number, floor_number, room_status)
       VALUES ($1, $2, $3, $4) RETURNING room_id`,
      [
        dormitory.rows[0].dormitory_id,
        roomNumber,
        Number(body.floor || 0),
        body.status === "Under maintenance"
          ? "maintenance"
          : body.status === "Closed"
            ? "closed"
            : "active",
      ],
    );
    for (let index = 1; index <= bedCount; index += 1) {
      await pool.query(
        `INSERT INTO beds (room_id, bed_label) VALUES ($1, $2)`,
        [inserted.rows[0].room_id, `Bed ${String(index).padStart(2, "0")}`],
      );
    }
    return res
      .status(201)
      .json({ ok: true, id: `${dormitory.rows[0].code}-${roomNumber}` });
  }

  if (section === "Allocations" && roleIs(req.session.user, "administrator")) {
    const targetStudent = await findStudentId(body.studentId || body.student);
    const bedId = await findBedId(body.room, body.bed);
    if (!targetStudent || !bedId)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Choose a known student, room, and bed.",
      );
    const eligible = await pool.query(
      `SELECT s.sex, d.gender_policy FROM students s
       JOIN beds b ON b.bed_id = $2 JOIN rooms r ON r.room_id = b.room_id
       JOIN dormitories d ON d.dormitory_id = r.dormitory_id
       WHERE s.student_id = $1 AND b.bed_status = 'active' AND r.room_status = 'active' AND d.dormitory_status = 'open'
         AND d.is_archived = false AND (d.gender_policy = 'mixed' OR d.gender_policy = s.sex)
         AND NOT EXISTS (SELECT 1 FROM allocations a WHERE a.student_id = s.student_id AND a.allocation_status = 'active')
         AND NOT EXISTS (SELECT 1 FROM allocations a WHERE a.bed_id = b.bed_id AND a.allocation_status = 'active')`,
      [targetStudent, bedId],
    );
    if (!eligible.rows[0])
      return fail(
        res,
        409,
        "ALLOCATION_UNAVAILABLE",
        "That student or bed is already assigned, closed, or not compatible with the dormitory policy.",
      );
    const inserted = await pool.query(
      `INSERT INTO allocations (student_id, bed_id, allocation_status, start_date, allocated_by_user_id)
       VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE), $5) RETURNING allocation_id`,
      [
        targetStudent,
        bedId,
        token(body.status || "active"),
        body.allocated || null,
        userId,
      ],
    );
    return res
      .status(201)
      .json({ ok: true, id: paddedId("AL", inserted.rows[0].allocation_id) });
  }

  if (section === "Complaints" && roleIs(req.session.user, "student")) {
    return fail(
      res,
      400,
      "USE_REPORT_ISSUE_WORKFLOW",
      "Submit Report Issues through the student Report Issue page.",
    );
  }

  if (
    section === "Maintenance" &&
    roleIs(req.session.user, "maintenance", "administrator")
  ) {
    if (role === "maintenance")
      return fail(
        res,
        403,
        "FORBIDDEN",
        "Maintenance Staff can only work on Report Issues verified by a Proctor.",
      );
    const issue = String(body.issue || "").trim();
    if (!issue)
      return fail(res, 400, "VALIDATION_ERROR", "Describe the repair issue.");
    const roomId = await findRoomId(body.location);
    const requestedByStudentId = body.student
      ? await findStudentId(body.student)
      : null;
    let assigneeId = null;
    if (body.assignedTo && body.assignedTo !== "Unassigned") {
      const assignee = await pool.query(
        "SELECT user_id FROM users WHERE display_name = $1 AND role = 'maintenance' LIMIT 1",
        [body.assignedTo],
      );
      assigneeId = assignee.rows[0]?.user_id || null;
    }
    const inserted = await pool.query(
      `INSERT INTO maintenance_jobs (room_id, requested_by_student_id, issue, location_note, priority, job_status, assigned_to_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING maintenance_job_id`,
      [
        roomId,
        requestedByStudentId,
        issue,
        String(body.location || "").trim(),
        token(body.priority || "medium"),
        token(body.status || "pending"),
        assigneeId,
      ],
    );
    return res
      .status(201)
      .json({
        ok: true,
        id: paddedId("MNT", inserted.rows[0].maintenance_job_id),
      });
  }

  if (section === "Rooms" && roleIs(req.session.user, "proctor")) {
    const roomId = await findRoomId(body.id || body.room);
    if (!roomId)
      return fail(
        res,
        404,
        "ROOM_NOT_FOUND",
        "Room was not found in your assigned dormitory.",
      );
    const assigned = await pool.query(
      `SELECT 1 FROM dormitory_proctors dp JOIN rooms r ON r.dormitory_id = dp.dormitory_id
       WHERE dp.user_id = $1 AND r.room_id = $2`,
      [userId, roomId],
    );
    if (!assigned.rows[0])
      return fail(
        res,
        403,
        "OUT_OF_SCOPE",
        "This room is outside your assigned dormitory.",
      );
    await pool.query(
      `INSERT INTO room_inspections (room_id, inspected_by_user_id, inspection_status, notes)
       VALUES ($1, $2, $3, $4)`,
      [
        roomId,
        userId,
        token(body.inspection || "good"),
        String(body.notes || ""),
      ],
    );
    return res.status(201).json({ ok: true });
  }

  return fail(
    res,
    403,
    "FORBIDDEN",
    "This role cannot create a record in that section.",
  );
}

async function updateRecord(req, res) {
  const { role, userId } = req.session.user;
  const section = req.params.section;
  const id = req.params.id;
  const body = req.body || {};
  if (section === "Requests") {
    return fail(
      res,
      403,
      "USE_REQUEST_WORKFLOW",
      "Requests can only be reviewed through the Proctor request page.",
    );
  }

  if (section === "Students" && roleIs(req.session.user, "administrator")) {
    const result = await pool.query(
      `UPDATE students SET full_name = $1, sex = $2, department = $3, year_of_study = $4,
       batch = $5, phone = $6, student_status = $7, updated_at = now()
       WHERE student_number = $8`,
      [
        String(body.name || "").trim(),
        token(body.sex || "other"),
        String(body.department || "").trim(),
        body.year ? Number(body.year) : null,
        String(body.batch || "").trim(),
        String(body.phone || "").trim(),
        token(body.status || "active"),
        id,
      ],
    );
    if (!result.rowCount)
      return fail(res, 404, "NOT_FOUND", "Student record was not found.");
    await pool.query(
      `UPDATE users u SET display_name = $1, phone = $2, updated_at = now()
       FROM students s WHERE s.user_id = u.user_id AND s.student_number = $3`,
      [String(body.name || "").trim(), String(body.phone || "").trim(), id],
    );
    return res.json({ ok: true });
  }

  if (section === "Dormitories" && roleIs(req.session.user, "administrator")) {
    const currentBlock = await pool.query(
      "SELECT is_archived FROM dormitories WHERE code = $1",
      [id],
    );
    if (currentBlock.rows[0]?.is_archived)
      return fail(
        res,
        409,
        "ARCHIVED_BLOCK",
        "Archived blocks are read-only so their historical records stay intact.",
      );
    const genderPolicy = token(body.genderPolicy || "mixed");
    if (!["male", "female", "mixed"].includes(genderPolicy))
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Choose male, female, or mixed as the dormitory policy.",
      );
    const fixedPolicy = id === "A" ? "male" : id === "B" ? "female" : null;
    if (fixedPolicy && genderPolicy !== fixedPolicy)
      return fail(
        res,
        409,
        "BLOCK_GENDER_FIXED",
        `Block ${id} is reserved for ${fixedPolicy} students.`,
      );
    if (genderPolicy !== "mixed") {
      const incompatible = await pool.query(
        `SELECT 1 FROM allocations a JOIN students s ON s.student_id = a.student_id
         JOIN beds b ON b.bed_id = a.bed_id JOIN rooms r ON r.room_id = b.room_id
         JOIN dormitories d ON d.dormitory_id = r.dormitory_id
         WHERE d.code = $1 AND a.allocation_status = 'active' AND s.sex <> $2 LIMIT 1`,
        [id, genderPolicy],
      );
      if (incompatible.rows[0])
        return fail(
          res,
          409,
          "INCOMPATIBLE_OCCUPANTS",
          "The dormitory policy cannot exclude students with active allocations. Move those students first.",
        );
    }
    const result = await pool.query(
      `UPDATE dormitories SET name = $1, campus = $2, gender_policy = $3, dormitory_status = $4, updated_at = now() WHERE code = $5`,
      [
        String(body.name || "").trim(),
        String(body.location || "").trim(),
        genderPolicy,
        token(body.status || "open"),
        id,
      ],
    );
    if (!result.rowCount)
      return fail(res, 404, "NOT_FOUND", "Dormitory was not found.");
    return res.json({ ok: true });
  }

  if (section === "Rooms" && roleIs(req.session.user, "administrator")) {
    const parts = String(id).split("-");
    const code = parts.shift();
    const roomNumber = parts.join("-");
    const room = await pool.query(
      `SELECT r.room_id FROM rooms r JOIN dormitories d ON d.dormitory_id = r.dormitory_id WHERE d.code = $1 AND r.room_number = $2`,
      [code, roomNumber],
    );
    if (!room.rows[0])
      return fail(res, 404, "NOT_FOUND", "Room was not found.");
    await pool.query(
      `UPDATE rooms SET floor_number = $1, room_status = $2, updated_at = now() WHERE room_id = $3`,
      [
        Number(body.floor || 0),
        body.status === "Under maintenance"
          ? "maintenance"
          : body.status === "Closed"
            ? "closed"
            : "active",
        room.rows[0].room_id,
      ],
    );
    const wantedBeds = Math.max(1, Math.min(12, Number(body.beds || 1)));
    const existing = await pool.query(
      `SELECT b.bed_id, b.bed_label, b.bed_status,
       EXISTS (SELECT 1 FROM allocations a WHERE a.bed_id = b.bed_id AND a.allocation_status = 'active') AS occupied
       FROM beds b WHERE b.room_id = $1 ORDER BY b.bed_label`,
      [room.rows[0].room_id],
    );
    const activeBeds = existing.rows.filter(
      (bed) => bed.bed_status === "active",
    );
    if (wantedBeds < activeBeds.filter((bed) => bed.occupied).length)
      return fail(
        res,
        409,
        "ROOM_OCCUPIED",
        "Room capacity cannot be lower than current occupancy.",
      );
    if (wantedBeds > activeBeds.length) {
      for (let index = activeBeds.length + 1; index <= wantedBeds; index += 1) {
        await pool.query(
          `INSERT INTO beds (room_id, bed_label) VALUES ($1, $2)`,
          [room.rows[0].room_id, `Bed ${String(index).padStart(2, "0")}`],
        );
      }
    } else if (wantedBeds < activeBeds.length) {
      const removeCount = activeBeds.length - wantedBeds;
      const unused = activeBeds
        .filter((bed) => !bed.occupied)
        .slice(0, removeCount);
      if (unused.length < removeCount)
        return fail(
          res,
          409,
          "ROOM_OCCUPIED",
          "There are not enough unoccupied beds to reduce room capacity.",
        );
      for (const bed of unused)
        await pool.query(
          "UPDATE beds SET bed_status = 'retired' WHERE bed_id = $1",
          [bed.bed_id],
        );
    }
    return res.json({ ok: true });
  }

  if (section === "Rooms" && roleIs(req.session.user, "proctor")) {
    const roomId = await findRoomId(id);
    if (!roomId) return fail(res, 404, "NOT_FOUND", "Room was not found.");
    const assigned = await pool.query(
      `SELECT 1 FROM dormitory_proctors dp JOIN rooms r ON r.dormitory_id = dp.dormitory_id
       WHERE dp.user_id = $1 AND r.room_id = $2`,
      [userId, roomId],
    );
    if (!assigned.rows[0])
      return fail(
        res,
        403,
        "OUT_OF_SCOPE",
        "This room is outside your assigned dormitory.",
      );
    await pool.query(
      `INSERT INTO room_inspections (room_id, inspected_by_user_id, inspection_status, notes)
       VALUES ($1, $2, $3, $4)`,
      [
        roomId,
        userId,
        token(body.inspection || "good"),
        String(body.notes || ""),
      ],
    );
    return res.json({ ok: true });
  }

  if (section === "Allocations" && roleIs(req.session.user, "administrator")) {
    const allocationId = numberFromDisplayId(id, "AL");
    if (!allocationId)
      return fail(res, 400, "INVALID_ID", "Allocation ID is invalid.");
    const status = token(body.status || "pending");
    if (!["pending", "active", "ended", "cancelled"].includes(status))
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Choose a valid allocation status.",
      );
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const allocation = await client.query(
        `SELECT a.student_id, a.bed_id FROM allocations a JOIN students s ON s.student_id = a.student_id
         WHERE a.allocation_id = $1 FOR UPDATE OF s`,
        [allocationId],
      );
      if (!allocation.rows[0]) {
        await client.query("ROLLBACK");
        return fail(res, 404, "NOT_FOUND", "Allocation was not found.");
      }
      if (status === "active") {
        const { student_id: studentId, bed_id: bedId } = allocation.rows[0];
        const eligible = await client.query(
          `SELECT 1 FROM students s JOIN beds b ON b.bed_id = $2
           JOIN rooms r ON r.room_id = b.room_id JOIN dormitories d ON d.dormitory_id = r.dormitory_id
           WHERE s.student_id = $1 AND s.student_status = 'active' AND b.bed_status = 'active'
             AND r.room_status = 'active' AND d.dormitory_status = 'open' AND d.is_archived = false
             AND (d.gender_policy = 'mixed' OR d.gender_policy = s.sex) FOR UPDATE OF s, b`,
          [studentId, bedId],
        );
        const occupied = await client.query(
          `SELECT 1 FROM allocations WHERE allocation_id <> $1 AND allocation_status = 'active'
           AND (student_id = $2 OR bed_id = $3) LIMIT 1`,
          [allocationId, studentId, bedId],
        );
        if (!eligible.rowCount || occupied.rowCount) {
          await client.query("ROLLBACK");
          return fail(
            res,
            409,
            "ALLOCATION_UNAVAILABLE",
            "This student or bed is unavailable or incompatible.",
          );
        }
      }
      await client.query(
        `UPDATE allocations SET allocation_status = $1,
         end_date = CASE WHEN $1 IN ('ended', 'cancelled') THEN GREATEST(COALESCE($2::date, start_date), CURRENT_DATE) ELSE NULL END,
         start_date = COALESCE($2::date, start_date), updated_at = now() WHERE allocation_id = $3`,
        [status, body.allocated || null, allocationId],
      );
      await client.query("COMMIT");
      return res.json({ ok: true });
    } catch (error) {
      await client.query("ROLLBACK");
      if (error.code === "23505")
        return fail(
          res,
          409,
          "ALLOCATION_UNAVAILABLE",
          "This student or bed is already assigned.",
        );
      throw error;
    } finally {
      client.release();
    }
  }

  if (section === "Students" && roleIs(req.session.user, "proctor")) {
    const student = await pool.query(
      `SELECT s.student_id FROM students s
       JOIN allocations a ON a.student_id = s.student_id AND a.allocation_status = 'active'
       JOIN beds b ON b.bed_id = a.bed_id JOIN rooms r ON r.room_id = b.room_id
       JOIN dormitory_proctors dp ON dp.dormitory_id = r.dormitory_id
       WHERE s.student_number = $1 AND dp.user_id = $2 LIMIT 1`,
      [id, userId],
    );
    if (!student.rows[0])
      return fail(
        res,
        404,
        "NOT_FOUND",
        "Resident was not found in your assigned dormitory.",
      );
    await pool.query(
      `INSERT INTO attendance_records (student_id, attendance_date, attendance_status, recorded_by_user_id)
       VALUES ($1, CURRENT_DATE, $2, $3)
       ON CONFLICT (student_id, attendance_date) DO UPDATE
       SET attendance_status = EXCLUDED.attendance_status, recorded_by_user_id = EXCLUDED.recorded_by_user_id, updated_at = now()`,
      [student.rows[0].student_id, token(body.attendance), userId],
    );
    return res.json({ ok: true });
  }

  if (section === "Complaints") {
    return fail(
      res,
      403,
      "FORBIDDEN",
      "Report Issue status can only change through verification and maintenance.",
    );
  }

  if (
    section === "Maintenance" &&
    roleIs(req.session.user, "maintenance", "administrator")
  ) {
    if (role === "maintenance")
      return fail(
        res,
        403,
        "FORBIDDEN",
        "Maintenance Staff can only close verified Report Issues with completion notes.",
      );
    const jobId = numberFromDisplayId(id, "MNT");
    if (!jobId)
      return fail(res, 400, "INVALID_ID", "Maintenance job ID is invalid.");
    const status = token(body.status || "pending");
    let assigneeId = null;
    if (body.assignedTo && body.assignedTo !== "Unassigned") {
      const assignee = await pool.query(
        "SELECT user_id FROM users WHERE display_name = $1 AND role = 'maintenance' LIMIT 1",
        [body.assignedTo],
      );
      assigneeId = assignee.rows[0]?.user_id || null;
      if (!assigneeId)
        return fail(
          res,
          400,
          "INVALID_ASSIGNEE",
          "Choose an existing maintenance account or Unassigned.",
        );
    }
    const result = await pool.query(
      `UPDATE maintenance_jobs SET issue = $1, location_note = $2, priority = $3, job_status = $4,
       assigned_to_user_id = $5, completed_at = CASE WHEN $4 = 'completed' THEN now() ELSE completed_at END, updated_at = now()
       WHERE maintenance_job_id = $6`,
      [
        String(body.issue || "").trim(),
        String(body.location || "").trim(),
        token(body.priority || "medium"),
        status,
        assigneeId,
        jobId,
      ],
    );
    if (!result.rowCount)
      return fail(res, 404, "NOT_FOUND", "Maintenance job was not found.");
    return res.json({ ok: true });
  }

  return fail(
    res,
    403,
    "FORBIDDEN",
    "This role cannot update a record in that section.",
  );
}

async function deleteRecord(req, res) {
  const { role } = req.session.user;
  const section = req.params.section;
  const id = req.params.id;
  let result;
  if (section === "Requests") {
    return fail(
      res,
      403,
      "USE_REQUEST_WORKFLOW",
      "Requests cannot be cancelled from the record manager.",
    );
  }

  if (section === "Students" && roleIs(req.session.user, "administrator")) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const student = await client.query(
        `SELECT s.student_id, s.user_id FROM students s
         WHERE s.student_number = $1 FOR UPDATE`,
        [id],
      );
      if (student.rows[0]) {
        await client.query(
          `UPDATE allocations SET allocation_status = 'ended', end_date = GREATEST(start_date, CURRENT_DATE), updated_at = now()
           WHERE student_id = $1 AND allocation_status = 'active'`,
          [student.rows[0].student_id],
        );
        await client.query(
          "UPDATE students SET student_status = 'inactive', updated_at = now() WHERE student_id = $1",
          [student.rows[0].student_id],
        );
        if (student.rows[0].user_id)
          await client.query(
            "UPDATE users SET account_status = 'disabled', updated_at = now() WHERE user_id = $1",
            [student.rows[0].user_id],
          );
      }
      await client.query("COMMIT");
      result = { rowCount: student.rowCount };
      if (student.rows[0]?.user_id)
        await revokeUserSessions(student.rows[0].user_id);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } else if (
    section === "Dormitories" &&
    roleIs(req.session.user, "administrator")
  ) {
    result = await pool.query(
      `UPDATE dormitories SET dormitory_status = 'temporarily_closed', updated_at = now() WHERE code = $1`,
      [id],
    );
  } else if (section === "Rooms" && roleIs(req.session.user, "administrator")) {
    const parts = String(id).split("-");
    const code = parts.shift();
    result = await pool.query(
      `UPDATE rooms r SET room_status = 'closed', updated_at = now() FROM dormitories d
       WHERE r.dormitory_id = d.dormitory_id AND d.code = $1 AND r.room_number = $2`,
      [code, parts.join("-")],
    );
  } else if (
    section === "Allocations" &&
    roleIs(req.session.user, "administrator")
  ) {
    const allocationId = numberFromDisplayId(id, "AL");
    result = allocationId
      ? await pool.query(
        `UPDATE allocations SET allocation_status = 'cancelled', end_date = CURRENT_DATE, updated_at = now() WHERE allocation_id = $1`,
        [allocationId],
      )
      : { rowCount: 0 };
  } else if (section === "Complaints") {
    return fail(
      res,
      403,
      "FORBIDDEN",
      "Report Issue status can only change through verification and maintenance.",
    );
  } else if (
    section === "Maintenance" &&
    roleIs(req.session.user, "maintenance", "administrator")
  ) {
    if (role === "maintenance")
      return fail(
        res,
        403,
        "FORBIDDEN",
        "Maintenance Staff can only close verified Report Issues with completion notes.",
      );
    const jobId = numberFromDisplayId(id, "MNT");
    result = jobId
      ? await pool.query(
        `UPDATE maintenance_jobs SET job_status = 'cancelled', updated_at = now() WHERE maintenance_job_id = $1 AND job_status <> 'completed'`,
        [jobId],
      )
      : { rowCount: 0 };
  } else {
    return fail(
      res,
      403,
      "FORBIDDEN",
      "This role cannot remove a record in that section.",
    );
  }

  if (!result.rowCount)
    return fail(
      res,
      404,
      "NOT_FOUND",
      "Record was not found or cannot be changed in its current status.",
    );
  return res.status(204).end();
}

export function createDashboardRouter() {
  const router = Router();

  router.use("/complaints", createComplaintRouter());
  router.use(createAccountRouter());

  router.get("/data", async (req, res) => {
    const { role, userId, studentId } = req.session.user;
    let data;
    if (role === "administrator") data = await loadAdministratorData();
    else if (role === "student") data = await loadStudentData(studentId);
    else if (role === "proctor") data = await loadProctorData(userId);
    else data = await loadMaintenanceData(userId);
    res.json({ data });
  });

  router.get("/room", async (req, res) => {
    if (req.session.user.role !== "student" || !req.session.user.studentId) {
      return fail(
        res,
        404,
        "ROOM_NOT_FOUND",
        "No current room is linked to this account.",
      );
    }
    const result = await pool.query(
      `SELECT d.name AS dormitory, d.code AS block, d.campus, r.floor_number, d.code || '-' || r.room_number AS room,
       b.bed_label AS bed, a.allocation_status,
       (SELECT count(*)::int FROM beds rb WHERE rb.room_id = r.room_id AND rb.bed_status <> 'retired') AS capacity
       FROM allocations a JOIN beds b ON b.bed_id = a.bed_id
       JOIN rooms r ON r.room_id = b.room_id JOIN dormitories d ON d.dormitory_id = r.dormitory_id
       WHERE a.student_id = $1 AND a.allocation_status = 'active' LIMIT 1`,
      [req.session.user.studentId],
    );
    if (!result.rows[0])
      return fail(
        res,
        404,
        "ROOM_NOT_FOUND",
        "No active room allocation was found.",
      );
    res.json({
      room: {
        ...result.rows[0],
        floor: result.rows[0].floor_number,
        status: titleCase(result.rows[0].allocation_status),
      },
    });
  });

  router.get("/requests", async (req, res) => {
    const user = req.session.user;
    if (user.role === "student" && user.studentId) {
      const result = await pool.query(
        `SELECT request_id, request_type, details, request_status, reviewer_note, created_at
        FROM accommodation_requests WHERE student_id = $1 ORDER BY created_at DESC`,
        [user.studentId],
      );
      return res.json({
        requests: result.rows.map((row) => mapRequestRow(row)),
      });
    }
    if (user.role === "proctor")
      return res.json({ requests: await loadProctorRequests(user.userId) });
    return fail(
      res,
      403,
      "FORBIDDEN",
      "Only students and proctors can view accommodation requests.",
    );
  });

  router.post("/requests", async (req, res) => {
    const user = req.session.user;
    if (user.role !== "student" || !user.studentId) {
      return fail(
        res,
        403,
        "FORBIDDEN",
        "Only a student can submit an accommodation request.",
      );
    }
    const requestType = token(req.body?.requestType);
    const details = String(req.body?.details || "").trim();
    const idempotencyKey = String(req.body?.submissionKey || "").trim();
    if (!allowedRequestTypes.has(requestType))
      return fail(res, 400, "VALIDATION_ERROR", "Choose a valid request type.");
    if (!details || details.length > 5000)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Enter request details (up to 5,000 characters).",
      );
    if (!/^[a-zA-Z0-9_-]{16,100}$/.test(idempotencyKey))
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "The submission key is invalid. Refresh the page and try again.",
      );

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const existing = await client.query(
        "SELECT request_id FROM accommodation_requests WHERE student_id = $1 AND idempotency_key = $2",
        [user.studentId, idempotencyKey],
      );
      if (existing.rows[0]) {
        await client.query("COMMIT");
        return res
          .status(200)
          .json({
            id: paddedId("REQ", existing.rows[0].request_id),
            duplicate: true,
          });
      }

      let recipients = await client.query(
        `SELECT DISTINCT dp.user_id
        FROM allocations a JOIN beds b ON b.bed_id = a.bed_id
        JOIN rooms r ON r.room_id = b.room_id
        JOIN dormitory_proctors dp ON dp.dormitory_id = r.dormitory_id
        JOIN users u ON u.user_id = dp.user_id AND u.role = 'proctor' AND u.account_status = 'active'
        WHERE a.student_id = $1 AND a.allocation_status = 'active'`,
        [user.studentId],
      );
      if (!recipients.rows.length) {
        recipients = await client.query(
          "SELECT user_id FROM users WHERE role = 'proctor' AND account_status = 'active'",
        );
      }
      if (!recipients.rows.length) {
        await client.query("ROLLBACK");
        return fail(
          res,
          409,
          "NO_PROCTOR",
          "No active Proctor account is available to receive this request yet.",
        );
      }

      const inserted = await client.query(
        `INSERT INTO accommodation_requests
        (student_id, request_type, details, request_status, idempotency_key)
        VALUES ($1, $2, $3, 'submitted', $4)
        ON CONFLICT (student_id, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
        RETURNING request_id`,
        [user.studentId, requestType, details, idempotencyKey],
      );
      if (!inserted.rows[0]) {
        const duplicate = await client.query(
          "SELECT request_id FROM accommodation_requests WHERE student_id = $1 AND idempotency_key = $2",
          [user.studentId, idempotencyKey],
        );
        await client.query("COMMIT");
        return res
          .status(200)
          .json({
            id: paddedId("REQ", duplicate.rows[0].request_id),
            duplicate: true,
          });
      }
      const requestId = inserted.rows[0].request_id;
      await client.query(
        `INSERT INTO system_notifications (user_id, request_id, notification_type, message)
        SELECT recipients.recipient_id, $1::bigint, 'request_submitted', $3::text
        FROM unnest($2::bigint[]) AS recipients(recipient_id)`,
        [
          requestId,
          recipients.rows.map((row) => row.user_id),
          `New student accommodation request: ${titleCase(requestType)}.`,
        ],
      );
      await client.query("COMMIT");
      return res
        .status(201)
        .json({ id: paddedId("REQ", requestId), status: "Submitted" });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  });

  router.patch("/requests/:id/review", async (req, res) => {
    const user = req.session.user;
    if (user.role !== "proctor")
      return fail(
        res,
        403,
        "FORBIDDEN",
        "Only a Proctor can review accommodation requests.",
      );
    const requestId = numberFromDisplayId(req.params.id, "REQ");
    const decision = token(req.body?.decision);
    const response = String(req.body?.response || "").trim();
    if (!requestId)
      return fail(res, 400, "INVALID_ID", "Request ID is invalid.");
    if (!["accepted", "rejected"].includes(decision))
      return fail(res, 400, "VALIDATION_ERROR", "Choose Accepted or Rejected.");
    if (!response || response.length > 2000)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Enter a Proctor response (up to 2,000 characters).",
      );

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const request = await client.query(
        `SELECT ar.request_id, ar.student_id, ar.request_status,
          ar.request_type, s.user_id AS student_user_id
        FROM accommodation_requests ar JOIN students s ON s.student_id = ar.student_id
        WHERE ar.request_id = $1 AND (
          EXISTS (
            SELECT 1 FROM allocations a JOIN beds b ON b.bed_id = a.bed_id
            JOIN rooms r ON r.room_id = b.room_id
            JOIN dormitory_proctors dp ON dp.dormitory_id = r.dormitory_id
            WHERE a.student_id = ar.student_id AND a.allocation_status = 'active' AND dp.user_id = $2
          ) OR NOT EXISTS (
            SELECT 1 FROM allocations a JOIN beds b ON b.bed_id = a.bed_id
            JOIN rooms r ON r.room_id = b.room_id
            JOIN dormitory_proctors dp ON dp.dormitory_id = r.dormitory_id
            WHERE a.student_id = ar.student_id AND a.allocation_status = 'active'
          )
        ) FOR UPDATE OF ar`,
        [requestId, user.userId],
      );
      if (!request.rows[0]) {
        await client.query("ROLLBACK");
        return fail(
          res,
          404,
          "NOT_FOUND",
          "Request was not found in your assigned dormitory or proctor queue.",
        );
      }
      if (request.rows[0].request_status !== "submitted") {
        await client.query("ROLLBACK");
        return fail(
          res,
          409,
          "INVALID_STATUS",
          "Only submitted requests can receive a Proctor decision.",
        );
      }
      await client.query(
        `UPDATE accommodation_requests
        SET request_status = $1, reviewer_note = $2, reviewed_by_user_id = $3,
          reviewed_at = now(), updated_at = now()
        WHERE request_id = $4`,
        [decision, response, user.userId, requestId],
      );
      if (request.rows[0].student_user_id) {
        await client.query(
          `INSERT INTO system_notifications (user_id, request_id, notification_type, message)
          VALUES ($1::bigint, $2::bigint, 'request_reviewed'::text, $3::text)`,
          [
            request.rows[0].student_user_id,
            requestId,
            `Your ${titleCase(request.rows[0].request_type).toLowerCase()} request was ${titleCase(decision)}. Proctor response: ${response}`,
          ],
        );
      }
      await client.query("COMMIT");
      return res.json({ ok: true, status: titleCase(decision) });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  });

  router.get("/profile", async (req, res) => {
    const result = await pool.query(
      `SELECT display_name, email, phone, notifications_enabled FROM users WHERE user_id = $1`,
      [req.session.user.userId],
    );
    const profile = result.rows[0];
    res.json({
      profile: {
        name: profile.display_name,
        email: profile.email,
        phone: profile.phone,
        notifications: profile.notifications_enabled,
      },
    });
  });

  router.get("/profile/photo", async (req, res) => {
    const result = await pool.query(
      "SELECT profile_photo, profile_photo_content_type FROM users WHERE user_id = $1",
      [req.session.user.userId],
    );
    if (!result.rows[0]?.profile_photo) return res.status(404).end();
    res.setHeader("Content-Type", result.rows[0].profile_photo_content_type);
    res.setHeader("Cache-Control", "private, no-store");
    return res.send(result.rows[0].profile_photo);
  });

  router.patch("/profile/photo", async (req, res) => {
    const match = String(req.body?.dataUrl || "").match(
      /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/,
    );
    if (!match)
      return fail(
        res,
        400,
        "INVALID_PHOTO",
        "Choose a JPG, PNG, or WebP profile photo.",
      );
    const photo = Buffer.from(match[2], "base64");
    if (!photo.length || photo.length > 2 * 1024 * 1024)
      return fail(
        res,
        400,
        "PHOTO_TOO_LARGE",
        "Profile photos must be 2 MB or smaller.",
      );
    const isJpeg = photo[0] === 0xff && photo[1] === 0xd8 && photo[2] === 0xff;
    const isPng = photo
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const isWebp =
      photo.toString("ascii", 0, 4) === "RIFF" &&
      photo.toString("ascii", 8, 12) === "WEBP";
    if (
      !(
        (match[1] === "image/jpeg" && isJpeg) ||
        (match[1] === "image/png" && isPng) ||
        (match[1] === "image/webp" && isWebp)
      )
    ) {
      return fail(
        res,
        400,
        "INVALID_PHOTO",
        "The file does not match the selected image format.",
      );
    }
    await pool.query(
      "UPDATE users SET profile_photo = $1, profile_photo_content_type = $2, updated_at = now() WHERE user_id = $3",
      [photo, match[1], req.session.user.userId],
    );
    return res.json({ ok: true });
  });

  router.delete("/profile/photo", async (req, res) => {
    await pool.query(
      "UPDATE users SET profile_photo = NULL, profile_photo_content_type = NULL, updated_at = now() WHERE user_id = $1",
      [req.session.user.userId],
    );
    return res.status(204).end();
  });

  router.patch("/profile", async (req, res) => {
    const user = req.session.user;
    const phone = String(req.body.phone || "").trim();
    const notifications = Boolean(req.body.notifications);
    if (user.role !== "administrator")
      return fail(
        res,
        403,
        "PROFILE_FIELDS_LOCKED",
        "Only the Administrator can change registered profile details.",
      );
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "")
      .trim()
      .toLowerCase();
    if (
      !name ||
      name.length > 160 ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      phone.length > 40
    )
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Enter a name, valid email and phone number up to 40 characters.",
      );
    const result = await pool.query(
      `UPDATE users SET display_name = $1, email = $2, phone = $3,
      notifications_enabled = $4, updated_at = now() WHERE user_id = $5
      RETURNING display_name, email, phone, notifications_enabled`,
      [name, email, phone, notifications, user.userId],
    );
    const profile = result.rows[0];
    user.displayName = profile.display_name;
    user.email = profile.email;
    res.json({
      profile: {
        name: profile.display_name,
        email: profile.email,
        phone: profile.phone,
        notifications: profile.notifications_enabled,
      },
    });
  });

  router.post("/records/:section", async (req, res) => createRecord(req, res));
  router.patch("/records/:section/:id", async (req, res) =>
    updateRecord(req, res),
  );
  router.delete("/records/:section/:id", async (req, res) =>
    deleteRecord(req, res),
  );

  return router;
}
