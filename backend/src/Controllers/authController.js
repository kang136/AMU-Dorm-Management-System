import bcrypt from "bcryptjs";
import { pool, revokeUserSessions } from "../config/db.js";
import { accountIsActive } from "../middleware/requireActiveUser.js";

async function loadIdentity(userId) {
  const result = await pool.query(
    `SELECT u.user_id, u.username, u.email, u.display_name, u.role, s.student_id, s.student_number,
       COALESCE((SELECT json_agg(json_build_object('code', b.code, 'name', b.name, 'genderPolicy', b.gender_policy) ORDER BY b.code)
         FROM (
           SELECT d.code, d.name, d.gender_policy FROM dormitory_proctors p JOIN dormitories d ON d.dormitory_id = p.dormitory_id
           WHERE p.user_id = u.user_id AND u.role = 'proctor'
           UNION ALL
           SELECT d.code, d.name, d.gender_policy FROM maintenance_staff_blocks m JOIN dormitories d ON d.dormitory_id = m.dormitory_id
           WHERE m.user_id = u.user_id AND u.role = 'maintenance'
         ) b), '[]'::json) AS blocks
     FROM users u LEFT JOIN students s ON s.user_id = u.user_id WHERE u.user_id = $1`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  let roleLabel = "";
  if (row.role === "proctor") {
    const policy = row.blocks.length === 1 ? row.blocks[0].genderPolicy : "";
    roleLabel =
      policy === "male"
        ? "Male Proctor"
        : policy === "female"
          ? "Female Proctor"
          : "Proctor";
  } else if (row.role === "maintenance") roleLabel = "Maintenance Staff";
  return {
    userId: row.user_id,
    username: row.username,
    studentId: row.student_id,
    studentNumber: row.student_number,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    blocks: row.blocks,
    staffIdentity: roleLabel
      ? `${roleLabel} — ${row.blocks.map((block) => block.name).join(" & ") || "No block assigned"}`
      : "",
  };
}

export async function login(req, res) {
  const body = req.body || {};
  const identifier = String(body.identifier || body.email || "").trim();
  const password = String(body.password || "");
  if (!identifier || !password)
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "An account identifier and password are required.",
      },
    });

  const lookup = identifier.includes("@")
    ? "lower(u.email) = lower($1)"
    : /^NSR\/\d{4}\/\d{2}$/i.test(identifier)
      ? "upper(s.student_number) = upper($1)"
      : "lower(u.username) = lower($1)";

  const result = await pool.query(
    `SELECT u.user_id, u.email, u.password_hash, u.display_name, u.role, u.account_status,
       s.student_id, s.student_number, s.student_status
     FROM users u LEFT JOIN students s ON s.user_id = u.user_id
     WHERE ${lookup}
     LIMIT 1`,
    [identifier],
  );
  const user = result.rows[0];
  const passwordMatches = user
    ? await bcrypt.compare(password, user.password_hash)
    : false;

  if (
    !user ||
    user.account_status !== "active" ||
    (user.role === "student" && user.student_status !== "active") ||
    !passwordMatches
  ) {
    return res.status(401).json({
      error: {
        code: "INVALID_CREDENTIALS",
        message: "The account identifier or password is incorrect.",
      },
    });
  }

  await new Promise((resolve, reject) =>
    req.session.regenerate((error) => (error ? reject(error) : resolve())),
  );
  req.session.user = await loadIdentity(user.user_id);
  await new Promise((resolve, reject) =>
    req.session.save((error) => (error ? reject(error) : resolve())),
  );
  res.json({ user: req.session.user });
}

export async function changePassword(req, res) {
  if (!req.session.user)
    return res.status(401).json({
      error: { code: "UNAUTHENTICATED", message: "Sign in to continue." },
    });
  if (!(await accountIsActive(req.session.user)))
    return res.status(401).json({
      error: {
        code: "ACCOUNT_DISABLED",
        message: "This account is not active.",
      },
    });

  const body = req.body || {};
  const currentPassword = String(body.currentPassword || "");
  const newPassword = String(body.newPassword || "");
  if (newPassword.length < 8)
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Use a password with at least 8 characters.",
      },
    });

  const result = await pool.query(
    "SELECT password_hash FROM users WHERE user_id = $1",
    [req.session.user.userId],
  );
  if (
    !result.rows[0] ||
    !(await bcrypt.compare(currentPassword, result.rows[0].password_hash))
  ) {
    return res.status(401).json({
      error: {
        code: "INVALID_PASSWORD",
        message: "Current password is incorrect.",
      },
    });
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await pool.query(
    "UPDATE users SET password_hash = $1, updated_at = now() WHERE user_id = $2",
    [passwordHash, req.session.user.userId],
  );
  await revokeUserSessions(req.session.user.userId, req.sessionID);
  res.json({ ok: true });
}

export async function getCurrentUser(req, res) {
  if (!req.session.user)
    return res.status(401).json({
      error: { code: "UNAUTHENTICATED", message: "Sign in to continue." },
    });
  if (!(await accountIsActive(req.session.user))) {
    req.session.destroy(() => {});
    return res.status(401).json({
      error: {
        code: "ACCOUNT_DISABLED",
        message: "This account is not active.",
      },
    });
  }
  res.json({ user: await loadIdentity(req.session.user.userId) });
}

export function logout(req, res) {
  req.session.destroy((error) => {
    if (error)
      return res.status(500).json({
        error: {
          code: "LOGOUT_FAILED",
          message: "Could not end the session.",
        },
      });
    res.clearCookie("amu.dorm.sid", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    res.status(204).end();
  });
}
