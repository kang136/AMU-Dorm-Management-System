import { Router } from "express";
import { pool } from "../config/db.js";

const categories = new Set([
  "Lighting",
  "Door",
  "Locker",
  "Bathroom",
  "Water Supply",
  "Electricity",
  "Furniture",
  "Window",
  "Cleanliness",
  "Other",
]);
const priorities = new Set(["low", "medium", "high", "urgent"]);
const maximumPhotoBytes = 5 * 1024 * 1024;

function fail(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}

function displayId(value) {
  const match = String(value || "").match(/^CMP(\d+)$/i);
  return match ? Number(match[1]) : null;
}

function dateOnly(value) {
  return new Date(value).toISOString().slice(0, 10);
}

function createTextPdf(lines) {
  const safe = (value) =>
    String(value ?? "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\x20-\x7E]/g, "?");
  const wrapped = lines.flatMap((line) => wrapText(safe(line)));
  const pages = [];
  for (let index = 0; index < wrapped.length; index += 48)
    pages.push(wrapped.slice(index, index + 48));
  const objects = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  const pageRefs = [];
  pages.forEach((page, index) => {
    const pageId = 4 + index * 2;
    const streamId = pageId + 1;
    pageRefs.push(`${pageId} 0 R`);
    const commands = ["BT", "/F1 10 Tf", "48 780 Td", "14 TL"];
    page.forEach((line) => commands.push(`(${safePdfText(line)}) Tj T*`));
    commands.push("ET");
    const stream = commands.join("\n");
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${streamId} 0 R >>`;
    objects[streamId] =
      `<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream`;
  });
  objects[2] = `<< /Type /Pages /Kids [${pageRefs.join(" ")}] /Count ${pages.length} >>`;
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = Buffer.byteLength(pdf, "ascii");
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1)
    pdf += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "ascii");
}

function wrapText(value) {
  const lines = [];
  let remaining = value;
  while (remaining.length > 88) {
    let cut = remaining.lastIndexOf(" ", 88);
    if (cut < 20) cut = 88;
    lines.push(remaining.slice(0, cut));
    remaining = remaining.slice(cut).trimStart();
  }
  if (remaining) lines.push(remaining);
  return lines;
}

function safePdfText(value) {
  return String(value)
    .replaceAll("\\", "\\\\")
    .replaceAll("(", "\\(")
    .replaceAll(")", "\\)");
}

function parsePhoto(photo) {
  if (!photo) return null;
  const match = String(photo.dataUrl || "").match(
    /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/,
  );
  if (!match)
    throw Object.assign(new Error("Upload a JPG, PNG, or WebP image."), {
      status: 400,
      code: "INVALID_PHOTO",
    });
  const data = Buffer.from(match[2], "base64");
  if (!data.length || data.length > maximumPhotoBytes) {
    throw Object.assign(new Error("The photo must be smaller than 5 MB."), {
      status: 400,
      code: "PHOTO_TOO_LARGE",
    });
  }
  return {
    fileName: String(photo.fileName || "report-issue-photo")
      .replace(/[\\/\0-\x1f]/g, "_")
      .slice(0, 180),
    contentType: match[1],
    data,
  };
}

function messageForStatus(status, title) {
  const text = `Report issue “${title}” ${status}.`;
  return text;
}

async function notify(queryable, userId, complaintId, type, message) {
  if (!userId) return;
  await queryable.query(
    `INSERT INTO system_notifications (user_id, complaint_id, notification_type, message)
     VALUES ($1::bigint, $2::bigint, $3::text, $4::text)`,
    [userId, complaintId, type, message],
  );
}

async function notifyRoomProctors(
  queryable,
  roomId,
  complaintId,
  type,
  message,
) {
  if (!roomId) return;
  await queryable.query(
    `INSERT INTO system_notifications (user_id, complaint_id, notification_type, message)
     SELECT DISTINCT dp.user_id, $2::bigint, $3::text, $4::text
     FROM dormitory_proctors dp JOIN rooms r ON r.dormitory_id = dp.dormitory_id
     WHERE r.room_id = $1::bigint`,
    [roomId, complaintId, type, message],
  );
}

async function loadComplaintRows(user) {
  const scope =
    user.role === "student"
      ? "c.student_id = $1"
      : user.role === "proctor"
        ? `EXISTS (
          SELECT 1 FROM dormitory_proctors dp JOIN rooms assigned_room ON assigned_room.dormitory_id = dp.dormitory_id
          WHERE dp.user_id = $1 AND assigned_room.room_id = c.room_id
        )`
        : user.role === "maintenance"
          ? "c.verified_by_user_id IS NOT NULL AND c.complaint_status IN ('under_review', 'resolved') AND c.assigned_to_user_id = $1 AND EXISTS (SELECT 1 FROM maintenance_staff_blocks msb JOIN rooms mr ON mr.dormitory_id = msb.dormitory_id WHERE msb.user_id = $1 AND mr.room_id = c.room_id)"
          : null;
  if (!scope) return null;
  const parameters =
    user.role === "student"
      ? [user.studentId]
      : user.role === "proctor" || user.role === "maintenance"
        ? [user.userId]
        : [];
  const result = await pool.query(
    `SELECT c.complaint_id, c.title, c.category, c.details, c.complaint_status,
       c.priority, c.rejection_reason, c.resolution_note, c.work_performed, c.created_at,
       c.verified_at, c.resolved_at, c.assigned_to_user_id, s.full_name AS student_name, s.student_number,
       verifier.display_name AS verified_by, assignee.display_name AS assigned_to,
       d.name AS dormitory, d.code AS dormitory_code, r.room_number, r.floor_number,
       EXISTS (SELECT 1 FROM complaint_attachments ca WHERE ca.complaint_id = c.complaint_id) AS has_photo
     FROM complaints c
     JOIN students s ON s.student_id = c.student_id
     LEFT JOIN users verifier ON verifier.user_id = c.verified_by_user_id
     LEFT JOIN users assignee ON assignee.user_id = c.assigned_to_user_id
     LEFT JOIN rooms r ON r.room_id = c.room_id
     LEFT JOIN dormitories d ON d.dormitory_id = r.dormitory_id
     WHERE ${scope}
     ORDER BY c.created_at DESC`,
    parameters,
  );
  return result.rows.map((row) => ({
    id: `CMP${String(row.complaint_id).padStart(3, "0")}`,
    title: row.title,
    category: row.category,
    details: row.details,
    status: row.complaint_status
      .replaceAll("_", " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase()),
    priority: row.priority[0].toUpperCase() + row.priority.slice(1),
    rejectionReason: row.rejection_reason,
    maintenanceNote: row.resolution_note,
    workPerformed: row.work_performed,
    verifiedBy: row.verified_by || "",
    assignedTo: row.assigned_to || "",
    submitted: dateOnly(row.created_at),
    verifiedAt: row.verified_at ? dateOnly(row.verified_at) : "",
    resolvedAt: row.resolved_at ? dateOnly(row.resolved_at) : "",
    student: row.student_name,
    studentId: row.student_number,
    dormitory: row.dormitory || "Not allocated",
    room:
      row.dormitory_code && row.room_number
        ? `${row.dormitory_code}-${row.room_number}`
        : "Not allocated",
    floor: row.floor_number == null ? "" : String(row.floor_number),
    hasPhoto: row.has_photo,
  }));
}

async function lockComplaint(client, complaintId, user) {
  const scope =
    user.role === "proctor"
      ? `AND EXISTS (
         SELECT 1 FROM dormitory_proctors dp JOIN rooms assigned_room ON assigned_room.dormitory_id = dp.dormitory_id
         WHERE dp.user_id = $2 AND assigned_room.room_id = c.room_id
       )`
      : "";
  const result = await client.query(
    `SELECT c.complaint_id, c.student_id, c.room_id, c.title, c.complaint_status
     FROM complaints c WHERE c.complaint_id = $1 ${scope} FOR UPDATE`,
    user.role === "proctor" ? [complaintId, user.userId] : [complaintId],
  );
  return result.rows[0] || null;
}

export function createComplaintRouter() {
  const router = Router();

  router.get("/", async (req, res) => {
    const complaints = await loadComplaintRows(req.session.user);
    if (!complaints)
      return fail(
        res,
        403,
        "FORBIDDEN",
        "Your role cannot view Report Issue records.",
      );
    return res.json({ complaints });
  });

  router.post("/", async (req, res) => {
    const user = req.session.user;
    if (user.role !== "student" || !user.studentId)
      return fail(
        res,
        403,
        "FORBIDDEN",
        "Only a signed-in student can submit a Report Issue.",
      );
    const body = req.body || {};
    const title = String(body.title || "").trim();
    const category = String(body.category || "").trim();
    const details = String(body.details || "").trim();
    const idempotencyKey = String(body.submissionKey || "").trim();
    if (
      !title ||
      title.length > 160 ||
      !categories.has(category) ||
      !details ||
      details.length > 5000
    ) {
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Enter a title, choose a valid category, and describe the problem (up to 5,000 characters). ",
      );
    }
    if (!idempotencyKey || idempotencyKey.length > 100)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Refresh the form and submit again.",
      );
    let photo;
    try {
      photo = parsePhoto(body.photo);
    } catch (error) {
      return fail(
        res,
        error.status || 400,
        error.code || "INVALID_PHOTO",
        error.message,
      );
    }

    const previous = await pool.query(
      `SELECT complaint_id FROM complaints WHERE student_id = $1 AND idempotency_key = $2`,
      [user.studentId, idempotencyKey],
    );
    if (previous.rows[0])
      return res
        .status(200)
        .json({
          id: `CMP${String(previous.rows[0].complaint_id).padStart(3, "0")}`,
          duplicate: true,
        });

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const room = await client.query(
        `SELECT b.room_id FROM allocations a JOIN beds b ON b.bed_id = a.bed_id
         WHERE a.student_id = $1 AND a.allocation_status = 'active' LIMIT 1`,
        [user.studentId],
      );
      const inserted = await client.query(
        `INSERT INTO complaints (student_id, room_id, title, category, details, idempotency_key)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING complaint_id, room_id`,
        [
          user.studentId,
          room.rows[0]?.room_id || null,
          title,
          category,
          details,
          idempotencyKey,
        ],
      );
      const complaintId = inserted.rows[0].complaint_id;
      if (photo) {
        await client.query(
          `INSERT INTO complaint_attachments (complaint_id, file_name, content_type, file_data)
           VALUES ($1, $2, $3, $4)`,
          [complaintId, photo.fileName, photo.contentType, photo.data],
        );
      }
      await notify(
        client,
        user.userId,
        complaintId,
        "complaint_submitted",
        messageForStatus("was submitted", title),
      );
      await notifyRoomProctors(
        client,
        inserted.rows[0].room_id,
        complaintId,
        "complaint_submitted",
        messageForStatus("was submitted", title),
      );
      await client.query("COMMIT");
      return res
        .status(201)
        .json({ id: `CMP${String(complaintId).padStart(3, "0")}` });
    } catch (error) {
      await client.query("ROLLBACK");
      if (error.code === "23505") {
        const duplicate = await pool.query(
          "SELECT complaint_id FROM complaints WHERE student_id = $1 AND idempotency_key = $2",
          [user.studentId, idempotencyKey],
        );
        if (duplicate.rows[0])
          return res
            .status(200)
            .json({
              id: `CMP${String(duplicate.rows[0].complaint_id).padStart(3, "0")}`,
              duplicate: true,
            });
      }
      throw error;
    } finally {
      client.release();
    }
  });

  router.patch("/:id/verify", async (req, res) => {
    const user = req.session.user;
    if (user.role !== "proctor")
      return fail(
        res,
        403,
        "FORBIDDEN",
        "Only a Proctor can verify Report Issues.",
      );
    const complaintId = displayId(req.params.id);
    const priority = String(req.body?.priority || "").toLowerCase();
    if (!complaintId || !priorities.has(priority))
      return fail(res, 400, "VALIDATION_ERROR", "Choose a valid priority.");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const complaint = await lockComplaint(client, complaintId, user);
      if (!complaint)
        return failAfterRollback(
          client,
          res,
          404,
          "NOT_FOUND",
          "Report Issue was not found in your assigned block.",
        );
      if (complaint.complaint_status !== "submitted")
        return failAfterRollback(
          client,
          res,
          409,
          "INVALID_STATUS",
          "Only submitted Report Issues can be verified.",
        );
      const maintenanceAssignee = await client.query(
        `SELECT u.user_id
         FROM rooms r
         JOIN maintenance_staff_blocks msb ON msb.dormitory_id = r.dormitory_id
         JOIN users u ON u.user_id = msb.user_id AND u.role = 'maintenance' AND u.account_status = 'active'
         WHERE r.room_id = $1
         ORDER BY (SELECT count(*) FROM complaints open_c
                   WHERE open_c.assigned_to_user_id = u.user_id AND open_c.complaint_status = 'under_review'), u.user_id
         LIMIT 1`,
        [complaint.room_id],
      );
      if (!maintenanceAssignee.rows[0])
        return failAfterRollback(
          client,
          res,
          409,
          "NO_MAINTENANCE_ASSIGNEE",
          "No active Maintenance Staff account is assigned to this block. Ask the Administrator to assign staff before verifying this report.",
        );
      const assigneeId = maintenanceAssignee.rows[0].user_id;
      await client.query(
        `UPDATE complaints SET complaint_status = 'under_review', priority = $1,
         verified_by_user_id = $2, assigned_to_user_id = $3, verified_at = now(), updated_at = now() WHERE complaint_id = $4`,
        [priority, user.userId, assigneeId, complaintId],
      );
      await client.query(
        `INSERT INTO maintenance_jobs (room_id, complaint_id, requested_by_student_id, issue,
         location_note, priority, job_status, assigned_to_user_id)
         VALUES ($1, $2, $3, $4, '', $5, 'assigned', $6)
         ON CONFLICT (complaint_id) WHERE complaint_id IS NOT NULL DO NOTHING`,
        [
          complaint.room_id,
          complaintId,
          complaint.student_id,
          complaint.title,
          priority,
          assigneeId,
        ],
      );
      await notify(
        client,
        complaint.student_id
          ? (
              await client.query(
                "SELECT user_id FROM students WHERE student_id = $1",
                [complaint.student_id],
              )
            ).rows[0]?.user_id
          : null,
        complaintId,
        "complaint_verified",
        messageForStatus(
          "was verified and sent to maintenance",
          complaint.title,
        ),
      );
      await notify(
        client,
        assigneeId,
        complaintId,
        "complaint_verified",
        messageForStatus("is ready for maintenance", complaint.title),
      );
      await client.query("COMMIT");
      return res.json({ ok: true });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  });

  router.patch("/:id/reject", async (req, res) => {
    const user = req.session.user;
    if (user.role !== "proctor")
      return fail(
        res,
        403,
        "FORBIDDEN",
        "Only a Proctor can reject Report Issues.",
      );
    const complaintId = displayId(req.params.id);
    const reason = String(req.body?.reason || "").trim();
    if (!complaintId || !reason || reason.length > 1000)
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Provide a rejection reason (up to 1,000 characters).",
      );
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const complaint = await lockComplaint(client, complaintId, user);
      if (!complaint)
        return failAfterRollback(
          client,
          res,
          404,
          "NOT_FOUND",
          "Report Issue was not found in your assigned block.",
        );
      if (complaint.complaint_status !== "submitted")
        return failAfterRollback(
          client,
          res,
          409,
          "INVALID_STATUS",
          "Only submitted Report Issues can be rejected.",
        );
      await client.query(
        `UPDATE complaints SET complaint_status = 'rejected', rejection_reason = $1,
         updated_at = now() WHERE complaint_id = $2`,
        [reason, complaintId],
      );
      const student = await client.query(
        "SELECT user_id FROM students WHERE student_id = $1",
        [complaint.student_id],
      );
      await notify(
        client,
        student.rows[0]?.user_id,
        complaintId,
        "complaint_rejected",
        `Report Issue “${complaint.title}” was rejected: ${reason}`,
      );
      await client.query("COMMIT");
      return res.json({ ok: true });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  });

  router.patch("/:id/resolve", async (req, res) => {
    const user = req.session.user;
    if (user.role !== "maintenance")
      return fail(
        res,
        403,
        "FORBIDDEN",
        "Only assigned Maintenance Staff can resolve Report Issues.",
      );
    const complaintId = displayId(req.params.id);
    const workPerformed = String(req.body?.workPerformed || "").trim();
    const note = String(
      req.body?.completionNote || req.body?.note || "",
    ).trim();
    if (
      !complaintId ||
      !workPerformed ||
      workPerformed.length > 3000 ||
      !note ||
      note.length > 2000
    )
      return fail(
        res,
        400,
        "VALIDATION_ERROR",
        "Enter the work performed and completion notes.",
      );
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `SELECT c.complaint_id, c.student_id, c.room_id, c.title, c.complaint_status
         FROM complaints c WHERE c.complaint_id = $1 AND c.verified_by_user_id IS NOT NULL
           AND c.assigned_to_user_id = $2 AND EXISTS (
             SELECT 1 FROM maintenance_staff_blocks msb JOIN rooms r ON r.dormitory_id = msb.dormitory_id
             WHERE msb.user_id = $2 AND r.room_id = c.room_id
           ) FOR UPDATE`,
        [complaintId, user.userId],
      );
      const complaint = result.rows[0];
      if (!complaint)
        return failAfterRollback(
          client,
          res,
          404,
          "NOT_FOUND",
          "Verified Report Issue was not found in your assigned work.",
        );
      if (complaint.complaint_status !== "under_review")
        return failAfterRollback(
          client,
          res,
          409,
          "INVALID_STATUS",
          "Only Report Issues under review can be marked resolved.",
        );
      await client.query(
        `UPDATE complaints SET complaint_status = 'resolved', work_performed = $1, resolution_note = $2,
         resolved_at = now(), updated_at = now() WHERE complaint_id = $3`,
        [workPerformed, note, complaintId],
      );
      await client.query(
        `UPDATE maintenance_jobs SET job_status = 'completed', completion_note = $1,
         completed_at = now(), updated_at = now() WHERE complaint_id = $2 AND assigned_to_user_id = $3`,
        [note, complaintId, user.userId],
      );
      const student = await client.query(
        "SELECT user_id FROM students WHERE student_id = $1",
        [complaint.student_id],
      );
      await notify(
        client,
        student.rows[0]?.user_id,
        complaintId,
        "complaint_resolved",
        messageForStatus("was resolved", complaint.title),
      );
      await notifyRoomProctors(
        client,
        complaint.room_id,
        complaintId,
        "complaint_resolved",
        messageForStatus("was resolved by maintenance", complaint.title),
      );
      await client.query("COMMIT");
      return res.json({ ok: true });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  });

  router.get("/:id/photo", async (req, res) => {
    const user = req.session.user;
    const complaintId = displayId(req.params.id);
    if (!complaintId)
      return fail(res, 400, "INVALID_ID", "Report Issue ID is invalid.");
    const scope =
      user.role === "student"
        ? "c.student_id = $2"
        : user.role === "proctor"
          ? `EXISTS (SELECT 1 FROM dormitory_proctors dp JOIN rooms assigned_room ON assigned_room.dormitory_id = dp.dormitory_id WHERE dp.user_id = $2 AND assigned_room.room_id = c.room_id)`
          : user.role === "maintenance"
            ? "c.verified_by_user_id IS NOT NULL AND c.complaint_status IN ('under_review', 'resolved') AND c.assigned_to_user_id = $2 AND EXISTS (SELECT 1 FROM maintenance_staff_blocks msb JOIN rooms mr ON mr.dormitory_id = msb.dormitory_id WHERE msb.user_id = $2 AND mr.room_id = c.room_id)"
            : null;
    if (!scope)
      return fail(
        res,
        403,
        "FORBIDDEN",
        "Your role cannot view Report Issue photos.",
      );
    const parameter = user.role === "student" ? user.studentId : user.userId;
    const parameters = [complaintId, parameter];
    const result = await pool.query(
      `SELECT ca.file_name, ca.content_type, ca.file_data
       FROM complaint_attachments ca JOIN complaints c ON c.complaint_id = ca.complaint_id
         WHERE c.complaint_id = $1 AND ${scope}`,
      parameters,
    );
    if (!result.rows[0])
      return fail(
        res,
        404,
        "PHOTO_NOT_FOUND",
        "This Report Issue does not have an attached photo.",
      );
    res.setHeader("Content-Type", result.rows[0].content_type);
    res.setHeader(
      "Content-Disposition",
      `inline; filename*=UTF-8''${encodeURIComponent(result.rows[0].file_name)}`,
    );
    res.setHeader("Cache-Control", "private, no-store");
    return res.send(result.rows[0].file_data);
  });

  router.get("/:id/workplace-report.pdf", async (req, res) => {
    const user = req.session.user;
    if (user.role !== "maintenance")
      return fail(
        res,
        403,
        "FORBIDDEN",
        "Only assigned Maintenance Staff can download workplace reports.",
      );
    const complaintId = displayId(req.params.id);
    if (!complaintId)
      return fail(res, 400, "INVALID_ID", "Report issue ID is invalid.");
    const result = await pool.query(
      `SELECT c.complaint_id, c.title, c.category, c.details, c.priority, c.complaint_status,
         c.work_performed, c.resolution_note, c.created_at, c.verified_at, c.resolved_at,
         s.full_name AS student_name, s.student_number, d.code AS block, d.name AS dormitory,
         r.floor_number, r.room_number, verifier.display_name AS proctor_name,
         assignee.display_name AS maintenance_name
       FROM complaints c JOIN students s ON s.student_id = c.student_id
       LEFT JOIN rooms r ON r.room_id = c.room_id LEFT JOIN dormitories d ON d.dormitory_id = r.dormitory_id
       LEFT JOIN users verifier ON verifier.user_id = c.verified_by_user_id
       LEFT JOIN users assignee ON assignee.user_id = c.assigned_to_user_id
       WHERE c.complaint_id = $1 AND c.complaint_status = 'resolved' AND c.assigned_to_user_id = $2
         AND EXISTS (SELECT 1 FROM maintenance_staff_blocks msb WHERE msb.user_id = $2 AND msb.dormitory_id = r.dormitory_id)`,
      [complaintId, user.userId],
    );
    if (!result.rows[0])
      return fail(
        res,
        404,
        "REPORT_NOT_FOUND",
        "Resolved report issue was not found in your assigned work history.",
      );
    const report = result.rows[0];
    const text = [
      "AMU DORMITORY - MAINTENANCE WORKPLACE REPORT",
      "",
      `Report ID: CMP${String(report.complaint_id).padStart(3, "0")}`,
      `Issue title: ${report.title}`,
      `Category: ${report.category}`,
      `Description: ${report.details}`,
      `Student: ${report.student_name} (${report.student_number})`,
      `Location: Block ${report.block || "—"}; ${report.dormitory || "—"}; Floor ${report.floor_number ?? "—"}; Room ${report.room_number || "—"}`,
      `Proctor verification: ${report.proctor_name || "—"} (${report.verified_at ? dateOnly(report.verified_at) : "—"})`,
      `Priority: ${report.priority}`,
      `Maintenance Staff: ${report.maintenance_name || "—"}`,
      `Work performed: ${report.work_performed || "—"}`,
      `Completion notes: ${report.resolution_note || "—"}`,
      `Submitted: ${dateOnly(report.created_at)}`,
      `Completed: ${report.resolved_at ? dateOnly(report.resolved_at) : "—"}`,
      `Final status: ${report.complaint_status}`,
    ];
    const pdf = createTextPdf(text);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=AMU-maintenance-${complaintId}.pdf`,
    );
    return res.send(pdf);
  });

  return router;
}

async function failAfterRollback(client, res, status, code, message) {
  await client.query("ROLLBACK");
  return fail(res, status, code, message);
}
