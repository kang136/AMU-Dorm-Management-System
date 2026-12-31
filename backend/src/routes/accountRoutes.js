import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool, revokeUserSessions } from "../config/db.js";

function fail(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}

function requireAdministrator(req, res) {
  if (req.session.user.role === "administrator") return true;
  fail(
    res,
    403,
    "FORBIDDEN",
    "Only the dormitory administrator can manage accounts and staff.",
  );
  return false;
}

function validStudentNumber(value) {
  return /^NSR\/\d{4}\/\d{2}$/i.test(value);
}

function normalizeStudentNumber(value) {
  const match = String(value || "")
    .trim()
    .match(/^NSR\/(\d{4})\/(\d{2})$/i);
  return match ? `NSR/${match[1]}/${match[2]}` : "";
}

function studentEmail(studentNumber) {
  return `${studentNumber.toLowerCase().replaceAll("/", ".")}@student.amu.local`;
}

function validEmail(email) {
  return email.length <= 254 && /^\S+@\S+\.\S+$/.test(email);
}

function validStaffUsername(username) {
  return (
    /^[a-z0-9]{3,40}$/.test(username) &&
    /[a-z]/.test(username) &&
    /[0-9]/.test(username)
  );
}

export function createAccountRouter() {
  const router = Router();

  router.get("/bed-map", async (req, res) => {
    if (!requireAdministrator(req, res)) return;
    const sex = String(req.query.sex || "all").toLowerCase();
    if (!["all", "male", "female", "other"].includes(sex))
      return fail(res, 400, "VALIDATION_ERROR", "Choose a valid sex.");
    const result = await pool.query(
      `SELECT d.code, d.name, d.gender_policy, d.dormitory_status, r.room_number, r.floor_number,
       r.room_status, b.bed_id, b.bed_label, b.bed_status, a.allocation_id IS NOT NULL AS occupied
       FROM dormitories d JOIN rooms r ON r.dormitory_id = d.dormitory_id
       JOIN beds b ON b.room_id = r.room_id
       LEFT JOIN allocations a ON a.bed_id = b.bed_id AND a.allocation_status = 'active'
       WHERE d.is_archived = false AND ($1 = 'all' OR d.gender_policy IN ($1, 'mixed'))
       ORDER BY d.code, r.floor_number, r.room_number, b.bed_label`,
      [sex],
    );
    return res.json({
      beds: result.rows.map((row) => ({
        id: String(row.bed_id),
        block: row.code,
        blockName: row.name,
        floor: row.floor_number,
        room: row.room_number,
        label: row.bed_label,
        status: row.occupied
          ? "occupied"
          : row.dormitory_status !== "open" ||
              row.room_status !== "active" ||
              row.bed_status !== "active"
            ? "unavailable"
            : "available",
      })),
    });
  });

  router.get("/registration-options", async (req, res) => {
    if (!requireAdministrator(req, res)) return;
    const sex = String(req.query.sex || "other").toLowerCase();
    if (!["male", "female", "other"].includes(sex))
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Choose male, female, or other.",
      );
    const result = await pool.query(
      `SELECT b.bed_id, d.code, d.name AS dormitory, r.room_number, r.floor_number,
       b.bed_label, d.gender_policy
       FROM beds b JOIN rooms r ON r.room_id = b.room_id
       JOIN dormitories d ON d.dormitory_id = r.dormitory_id
       WHERE b.bed_status = 'active' AND r.room_status = 'active' AND d.dormitory_status = 'open' AND d.is_archived = false
         AND (d.gender_policy = 'mixed' OR d.gender_policy = $1)
         AND NOT EXISTS (SELECT 1 FROM allocations a WHERE a.bed_id = b.bed_id AND a.allocation_status = 'active')
       ORDER BY d.code, r.floor_number, r.room_number, b.bed_label`,
      [sex],
    );
    return res.json({
      beds: result.rows.map((row) => ({
        id: String(row.bed_id),
        label: `${row.dormitory} · ${row.code}-${row.room_number} · ${["Ground Floor (G)", "First Floor (F1)", "Second Floor (F2)", "Third Floor (F3)"][Number(row.floor_number)] || `Floor ${row.floor_number}`} · ${row.bed_label}`,
        room: `${row.code}-${row.room_number}`,
        bed: row.bed_label,
      })),
    });
  });

  router.post("/students", async (req, res) => {
    if (!requireAdministrator(req, res)) return;
    const body = req.body || {};
    const studentNumber = normalizeStudentNumber(body.studentNumber);
    const fullName = String(body.fullName || "").trim();
    const sex = String(body.sex || "").toLowerCase();
    const department = String(body.department || "").trim();
    const year = Number(body.yearOfStudy);
    const batch = String(body.batch || "").trim();
    const phone = String(body.phone || "").trim();
    const password = String(body.password || "");
    const confirmPassword = String(body.confirmPassword || "");
    const bedId = Number(body.bedId);
    if (!validStudentNumber(String(body.studentNumber || "").trim()))
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Student ID must use NSR/XXXX/YY format.",
      );
    if (
      !fullName ||
      !["male", "female", "other"].includes(sex) ||
      !department ||
      !Number.isInteger(year) ||
      year < 1 ||
      year > 12 ||
      !batch ||
      !phone
    ) {
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Complete the student name, sex, department, year, batch, and phone fields.",
      );
    }
    if (password.length < 8 || password !== confirmPassword)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Passwords must match and contain at least 8 characters.",
      );
    if (!Number.isSafeInteger(bedId) || bedId < 1)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Choose an available room and bed.",
      );

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const bed = await client.query(
        `SELECT b.bed_id, d.gender_policy FROM beds b
         JOIN rooms r ON r.room_id = b.room_id JOIN dormitories d ON d.dormitory_id = r.dormitory_id
         WHERE b.bed_id = $1 AND b.bed_status = 'active' AND r.room_status = 'active' AND d.dormitory_status = 'open' AND d.is_archived = false
         FOR UPDATE OF b`,
        [bedId],
      );
      if (
        !bed.rows[0] ||
        (bed.rows[0].gender_policy !== "mixed" &&
          bed.rows[0].gender_policy !== sex)
      ) {
        await client.query("ROLLBACK");
        return fail(
          res,
          409,
          "BED_UNAVAILABLE",
          "That bed is unavailable or does not match the student's dormitory eligibility. Choose another bed.",
        );
      }
      const occupied = await client.query(
        "SELECT 1 FROM allocations WHERE bed_id = $1 AND allocation_status = 'active'",
        [bedId],
      );
      if (occupied.rows[0]) {
        await client.query("ROLLBACK");
        return fail(
          res,
          409,
          "BED_UNAVAILABLE",
          "That bed was just assigned. Refresh the available-bed list and choose another.",
        );
      }
      const passwordHash = await bcrypt.hash(password, 12);
      const userResult = await client.query(
        `INSERT INTO users (email, username, password_hash, display_name, phone, role, account_status)
         VALUES ($1, $2, $3, $4, $5, 'student', 'active') RETURNING user_id`,
        [
          studentEmail(studentNumber),
          studentNumber,
          passwordHash,
          fullName,
          phone,
        ],
      );
      const studentResult = await client.query(
        `INSERT INTO students (user_id, student_number, full_name, sex, department, year_of_study, batch, phone, student_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active') RETURNING student_id`,
        [
          userResult.rows[0].user_id,
          studentNumber,
          fullName,
          sex,
          department,
          year,
          batch,
          phone,
        ],
      );
      await client.query(
        `INSERT INTO allocations (student_id, bed_id, allocation_status, allocated_by_user_id)
         VALUES ($1, $2, 'active', $3)`,
        [studentResult.rows[0].student_id, bedId, req.session.user.userId],
      );
      await client.query("COMMIT");
      return res.status(201).json({ studentNumber });
    } catch (error) {
      await client.query("ROLLBACK");
      if (error.code === "23505")
        return fail(
          res,
          409,
          "DUPLICATE_STUDENT",
          "That student ID or account already exists.",
        );
      throw error;
    } finally {
      client.release();
    }
  });

  router.patch("/students/:studentNumber/status", async (req, res) => {
    if (!requireAdministrator(req, res)) return;
    const studentNumber = normalizeStudentNumber(req.params.studentNumber);
    const active = req.body?.active;
    if (!studentNumber || typeof active !== "boolean")
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Choose a valid student and account status.",
      );
    const result = await pool.query(
      `UPDATE students s SET student_status = $1, updated_at = now()
       FROM users u WHERE u.user_id = s.user_id AND s.student_number = $2
       RETURNING u.user_id`,
      [active ? "active" : "inactive", studentNumber],
    );
    if (!result.rows[0])
      return fail(res, 404, "NOT_FOUND", "Student account was not found.");
    await pool.query(
      "UPDATE users SET account_status = $1, updated_at = now() WHERE user_id = $2",
      [active ? "active" : "disabled", result.rows[0].user_id],
    );
    if (!active) await revokeUserSessions(result.rows[0].user_id);
    return res.json({ ok: true });
  });

  router.patch("/students/:studentNumber/profile", async (req, res) => {
    if (!requireAdministrator(req, res)) return;
    const studentNumber = normalizeStudentNumber(req.params.studentNumber);
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "")
      .trim()
      .toLowerCase();
    const phone = String(req.body?.phone || "").trim();
    if (
      !studentNumber ||
      !name ||
      name.length > 160 ||
      !validEmail(email) ||
      phone.length > 40
    ) {
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Enter a name, valid email and phone number up to 40 characters.",
      );
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        "UPDATE students SET full_name = $1, phone = $2, updated_at = now() WHERE student_number = $3 RETURNING user_id",
        [name, phone, studentNumber],
      );
      if (!result.rows[0]?.user_id) {
        await client.query("ROLLBACK");
        return fail(res, 404, "NOT_FOUND", "Student account was not found.");
      }
      await client.query(
        "UPDATE users SET display_name = $1, email = $2, phone = $3, updated_at = now() WHERE user_id = $4",
        [name, email, phone, result.rows[0].user_id],
      );
      await client.query("COMMIT");
      return res.json({ ok: true });
    } catch (error) {
      await client.query("ROLLBACK");
      if (error.code === "23505")
        return fail(
          res,
          409,
          "DUPLICATE_EMAIL",
          "That email address is already in use.",
        );
      throw error;
    } finally {
      client.release();
    }
  });

  router.patch("/students/:studentNumber/password", async (req, res) => {
    if (!requireAdministrator(req, res)) return;
    const studentNumber = normalizeStudentNumber(req.params.studentNumber);
    const password = String(req.body?.password || "");
    const confirmPassword = String(req.body?.confirmPassword || "");
    if (!studentNumber || password.length < 8 || password !== confirmPassword) {
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Enter matching passwords with at least 8 characters.",
      );
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `UPDATE users u SET password_hash = $1, updated_at = now()
       FROM students s WHERE s.user_id = u.user_id AND s.student_number = $2 RETURNING u.user_id`,
      [passwordHash, studentNumber],
    );
    if (!result.rowCount)
      return fail(res, 404, "NOT_FOUND", "Student account was not found.");
    await revokeUserSessions(result.rows[0].user_id);
    return res.json({ ok: true });
  });

  router.post("/students/:studentNumber/allocation", async (req, res) => {
    if (!requireAdministrator(req, res)) return;
    const studentNumber = normalizeStudentNumber(req.params.studentNumber);
    const bedId = Number(req.body?.bedId);
    if (!studentNumber || !Number.isSafeInteger(bedId) || bedId < 1)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Choose a valid student and available bed.",
      );
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const student = await client.query(
        "SELECT student_id, sex FROM students WHERE student_number = $1 AND student_status = 'active' FOR UPDATE",
        [studentNumber],
      );
      if (!student.rows[0]) {
        await client.query("ROLLBACK");
        return fail(
          res,
          404,
          "STUDENT_NOT_FOUND",
          "Active student record was not found.",
        );
      }
      const bed = await client.query(
        `SELECT b.bed_id, d.gender_policy, r.room_number, d.code, d.name
         FROM beds b JOIN rooms r ON r.room_id = b.room_id JOIN dormitories d ON d.dormitory_id = r.dormitory_id
         WHERE b.bed_id = $1 AND b.bed_status = 'active' AND r.room_status = 'active' AND d.dormitory_status = 'open' AND d.is_archived = false
         FOR UPDATE OF b`,
        [bedId],
      );
      if (
        !bed.rows[0] ||
        (bed.rows[0].gender_policy !== "mixed" &&
          bed.rows[0].gender_policy !== student.rows[0].sex)
      ) {
        await client.query("ROLLBACK");
        return fail(
          res,
          409,
          "BED_UNAVAILABLE",
          "That bed is unavailable or does not match the student's block eligibility.",
        );
      }
      const existing = await client.query(
        "SELECT allocation_id, bed_id FROM allocations WHERE student_id = $1 AND allocation_status = 'active' FOR UPDATE",
        [student.rows[0].student_id],
      );
      if (existing.rows[0]?.bed_id === bedId) {
        await client.query("ROLLBACK");
        return fail(
          res,
          409,
          "ALREADY_ALLOCATED",
          "The student is already assigned to that bed.",
        );
      }
      const occupied = await client.query(
        "SELECT 1 FROM allocations WHERE bed_id = $1 AND allocation_status = 'active'",
        [bedId],
      );
      if (occupied.rows[0]) {
        await client.query("ROLLBACK");
        return fail(
          res,
          409,
          "BED_UNAVAILABLE",
          "That bed was just assigned. Refresh the bed list and choose another.",
        );
      }
      if (existing.rows[0]) {
        await client.query(
          "UPDATE allocations SET allocation_status = 'ended', end_date = GREATEST(start_date, CURRENT_DATE), updated_at = now() WHERE allocation_id = $1",
          [existing.rows[0].allocation_id],
        );
      }
      await client.query(
        `INSERT INTO allocations (student_id, bed_id, allocation_status, allocated_by_user_id, note)
         VALUES ($1, $2, 'active', $3, $4)`,
        [
          student.rows[0].student_id,
          bedId,
          req.session.user.userId,
          existing.rows[0]
            ? "Administrator transfer"
            : "Administrator allocation",
        ],
      );
      await client.query("COMMIT");
      return res.json({
        ok: true,
        room: `${bed.rows[0].code}-${bed.rows[0].room_number}`,
        dormitory: bed.rows[0].name,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      if (error.code === "23505")
        return fail(
          res,
          409,
          "BED_UNAVAILABLE",
          "That bed is no longer available. Refresh and choose another.",
        );
      throw error;
    } finally {
      client.release();
    }
  });

  router.get("/staff", async (req, res) => {
    if (!requireAdministrator(req, res)) return;
    const [staff, blocks] = await Promise.all([
      pool.query(`SELECT u.user_id, u.username, u.email, u.display_name, u.phone, u.role, u.account_status,
        COALESCE(array_agg(DISTINCT d.code) FILTER (WHERE d.code IS NOT NULL), ARRAY[]::text[]) AS blocks
        FROM users u
        LEFT JOIN dormitory_proctors dp ON dp.user_id = u.user_id AND u.role = 'proctor'
        LEFT JOIN maintenance_staff_blocks msb ON msb.user_id = u.user_id AND u.role = 'maintenance'
        LEFT JOIN dormitories d ON d.dormitory_id = COALESCE(dp.dormitory_id, msb.dormitory_id)
        WHERE u.role IN ('proctor', 'maintenance')
        GROUP BY u.user_id ORDER BY u.role, lower(u.display_name)`),
      pool.query(
        "SELECT code, name, gender_policy FROM dormitories WHERE is_archived = false ORDER BY code",
      ),
    ]);
    return res.json({
      staff: staff.rows.map((row) => ({
        id: String(row.user_id),
        username: row.username,
        email: row.email,
        name: row.display_name,
        phone: row.phone,
        role: row.role,
        active: row.account_status === "active",
        blocks: row.blocks,
      })),
      blocks: blocks.rows.map((row) => ({
        code: row.code,
        name: row.name,
        genderPolicy: row.gender_policy,
      })),
    });
  });

  router.post("/staff", async (req, res) => {
    if (!requireAdministrator(req, res)) return;
    const body = req.body || {};
    const role = String(body.role || "").toLowerCase();
    const username = String(body.username || "");
    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    const password = String(body.password || "");
    const confirmPassword = String(body.confirmPassword || "");
    const blockCodes = [
      ...new Set(
        (Array.isArray(body.blocks) ? body.blocks : [])
          .map((code) => String(code).trim().toUpperCase())
          .filter(Boolean),
      ),
    ];
    if (!["proctor", "maintenance"].includes(role))
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Choose Proctor or Maintenance Staff.",
      );
    if (!validStaffUsername(username))
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Use 3–40 lowercase letters and numbers, including at least one of each.",
      );
    if (!name || name.length > 160)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Enter the staff member's full name.",
      );
    if (!validEmail(email) || phone.length > 40)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Enter a valid email and phone number up to 40 characters.",
      );
    if (password.length < 8 || password !== confirmPassword)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Passwords must match and contain at least 8 characters.",
      );
    if (
      (role === "proctor" && blockCodes.length !== 1) ||
      (role === "maintenance" && blockCodes.length < 1)
    ) {
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        role === "proctor"
          ? "A Proctor must be assigned to exactly one block."
          : "Assign Maintenance Staff to at least one block.",
      );
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const selectedBlocks = await client.query(
        "SELECT dormitory_id, code FROM dormitories WHERE code = ANY($1::text[]) AND is_archived = false",
        [blockCodes],
      );
      if (selectedBlocks.rowCount !== blockCodes.length) {
        await client.query("ROLLBACK");
        return fail(
          res,
          400,
          "INVALID_BLOCK",
          "Choose existing dormitory blocks.",
        );
      }
      const passwordHash = await bcrypt.hash(password, 12);
      const inserted = await client.query(
        `INSERT INTO users
        (username, email, password_hash, display_name, phone, role, account_status)
        VALUES ($1, $2, $3, $4, $5, $6, 'active') RETURNING user_id`,
        [username, email, passwordHash, name, phone, role],
      );
      for (const block of selectedBlocks.rows) {
        if (role === "proctor") {
          await client.query(
            "INSERT INTO dormitory_proctors (dormitory_id, user_id) VALUES ($1, $2)",
            [block.dormitory_id, inserted.rows[0].user_id],
          );
        } else {
          await client.query(
            "INSERT INTO maintenance_staff_blocks (user_id, dormitory_id) VALUES ($1, $2)",
            [inserted.rows[0].user_id, block.dormitory_id],
          );
        }
      }
      await client.query("COMMIT");
      return res.status(201).json({ id: String(inserted.rows[0].user_id) });
    } catch (error) {
      await client.query("ROLLBACK");
      if (error.code === "23505")
        return fail(
          res,
          409,
          "DUPLICATE_ACCOUNT",
          "That username or email is already in use.",
        );
      throw error;
    } finally {
      client.release();
    }
  });

  router.patch("/staff/:userId", async (req, res) => {
    if (!requireAdministrator(req, res)) return;
    const userId = Number(req.params.userId);
    const body = req.body || {};
    const name = String(body.name || "").trim();
    const username = String(body.username || "");
    const phone = String(body.phone || "").trim();
    const active = body.active;
    const blockCodes = [
      ...new Set(
        (Array.isArray(body.blocks) ? body.blocks : [])
          .map((code) => String(code).trim().toUpperCase())
          .filter(Boolean),
      ),
    ];
    if (!Number.isSafeInteger(userId) || userId < 1)
      return fail(res, 400, "INVALID_ID", "Staff account ID is invalid.");
    if (!validStaffUsername(username))
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Use 3–40 lowercase letters and numbers, including at least one of each.",
      );
    if (!name || name.length > 160 || typeof active !== "boolean") {
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Provide a valid name and account status.",
      );
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const current = await client.query(
        "SELECT role, email FROM users WHERE user_id = $1 AND role IN ('proctor', 'maintenance') FOR UPDATE",
        [userId],
      );
      if (!current.rows[0]) {
        await client.query("ROLLBACK");
        return fail(res, 404, "NOT_FOUND", "Staff account was not found.");
      }
      const role = current.rows[0].role;
      const email = String(body.email ?? current.rows[0].email)
        .trim()
        .toLowerCase();
      if (!validEmail(email) || phone.length > 40) {
        await client.query("ROLLBACK");
        return fail(
          res,
          400,
          "VALIDATION_ERROR",
          "Enter a valid email and phone number up to 40 characters.",
        );
      }
      if (
        (role === "proctor" && blockCodes.length !== 1) ||
        (role === "maintenance" && blockCodes.length < 1)
      ) {
        await client.query("ROLLBACK");
        return fail(
          res,
          400,
          "VALIDATION_ERROR",
          role === "proctor"
            ? "A Proctor must be assigned to exactly one block."
            : "Assign Maintenance Staff to at least one block.",
        );
      }
      const selectedBlocks = await client.query(
        "SELECT dormitory_id FROM dormitories WHERE code = ANY($1::text[]) AND is_archived = false",
        [blockCodes],
      );
      if (selectedBlocks.rowCount !== blockCodes.length) {
        await client.query("ROLLBACK");
        return fail(
          res,
          400,
          "INVALID_BLOCK",
          "Choose existing dormitory blocks.",
        );
      }
      if (role === "maintenance") {
        const selectedIds = selectedBlocks.rows.map(
          (block) => block.dormitory_id,
        );
        const strandedWork = await client.query(
          `SELECT 1 FROM complaints c JOIN rooms r ON r.room_id = c.room_id
           WHERE c.assigned_to_user_id = $1 AND c.complaint_status = 'under_review'
             AND ($2::boolean = false OR NOT (r.dormitory_id = ANY($3::bigint[]))) LIMIT 1`,
          [userId, active, selectedIds],
        );
        if (strandedWork.rows[0]) {
          await client.query("ROLLBACK");
          return fail(
            res,
            409,
            "ACTIVE_WORK_ASSIGNED",
            "Resolve the staff member's open Report Issues before deactivating them or removing a block assignment.",
          );
        }
      }
      await client.query(
        `UPDATE users SET username = $1, email = $2, display_name = $3, phone = $4,
        account_status = $5, updated_at = now() WHERE user_id = $6`,
        [username, email, name, phone, active ? "active" : "disabled", userId],
      );
      if (role === "proctor") {
        await client.query(
          "DELETE FROM dormitory_proctors WHERE user_id = $1",
          [userId],
        );
        await client.query(
          "INSERT INTO dormitory_proctors (dormitory_id, user_id) VALUES ($1, $2)",
          [selectedBlocks.rows[0].dormitory_id, userId],
        );
      } else {
        await client.query(
          "DELETE FROM maintenance_staff_blocks WHERE user_id = $1",
          [userId],
        );
        for (const block of selectedBlocks.rows) {
          await client.query(
            "INSERT INTO maintenance_staff_blocks (user_id, dormitory_id) VALUES ($1, $2)",
            [userId, block.dormitory_id],
          );
        }
      }
      await client.query("COMMIT");
      if (!active) await revokeUserSessions(userId);
      return res.json({ ok: true });
    } catch (error) {
      await client.query("ROLLBACK");
      if (error.code === "23505")
        return fail(
          res,
          409,
          "DUPLICATE_ACCOUNT",
          "That username or email is already in use.",
        );
      throw error;
    } finally {
      client.release();
    }
  });

  router.patch("/staff/:userId/password", async (req, res) => {
    if (!requireAdministrator(req, res)) return;
    const userId = Number(req.params.userId);
    const password = String(req.body?.password || "");
    const confirmPassword = String(req.body?.confirmPassword || "");
    if (
      !Number.isSafeInteger(userId) ||
      userId < 1 ||
      password.length < 8 ||
      password !== confirmPassword
    ) {
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Enter matching passwords with at least 8 characters.",
      );
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      "UPDATE users SET password_hash = $1, updated_at = now() WHERE user_id = $2 AND role IN ('proctor', 'maintenance')",
      [passwordHash, userId],
    );
    if (!result.rowCount)
      return fail(res, 404, "NOT_FOUND", "Staff account was not found.");
    await revokeUserSessions(userId);
    return res.json({ ok: true });
  });

  router.get("/notifications", async (req, res) => {
    const result = await pool.query(
      `SELECT notification_id, notification_type, message, complaint_id, created_at, read_at
       FROM system_notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
      [req.session.user.userId],
    );
    return res.json({
      notifications: result.rows.map((row) => ({
        id: String(row.notification_id),
        type: row.notification_type,
        message: row.message,
        complaintId: row.complaint_id
          ? `CMP${String(row.complaint_id).padStart(3, "0")}`
          : "",
        createdAt: row.created_at,
        read: Boolean(row.read_at),
      })),
    });
  });

  router.post("/notifications/read", async (req, res) => {
    await pool.query(
      "UPDATE system_notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL",
      [req.session.user.userId],
    );
    return res.json({ ok: true });
  });

  return router;
}
