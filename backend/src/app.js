import "dotenv/config";
import bcrypt from "bcryptjs";
import connectPgSimple from "connect-pg-simple";
import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import session from "express-session";
import helmet from "helmet";
import { pool, revokeUserSessions } from "./db.js";
import { createDashboardRouter } from "./routes/dashboardRoutes.js";

const app = express();
const PgSession = connectPgSimple(session);
const api = express.Router();

async function accountIsActive(user) {
  const result = await pool.query(
    `SELECT u.account_status, u.role, s.student_status FROM users u
     LEFT JOIN students s ON s.user_id = u.user_id WHERE u.user_id = $1`, [user.userId]
  );
  const account = result.rows[0];
  return Boolean(account && account.account_status === "active" && account.role === user.role && (user.role !== "student" || account.student_status === "active"));
}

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
     FROM users u LEFT JOIN students s ON s.user_id = u.user_id WHERE u.user_id = $1`, [userId]
  );
  const row = result.rows[0];
  if (!row) return null;
  let roleLabel = "";
  if (row.role === "proctor") {
    const policy = row.blocks.length === 1 ? row.blocks[0].genderPolicy : "";
    roleLabel = policy === "male" ? "Male Proctor" : policy === "female" ? "Female Proctor" : "Proctor";
  } else if (row.role === "maintenance") roleLabel = "Maintenance Staff";
  return {
    userId: row.user_id, username: row.username, studentId: row.student_id, studentNumber: row.student_number,
    email: row.email, displayName: row.display_name, role: row.role, blocks: row.blocks,
    staffIdentity: roleLabel ? `${roleLabel} — ${row.blocks.map((block) => block.name).join(" & ") || "No block assigned"}` : ""
  };
}

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:5173", credentials: true }));
app.use(express.json({ limit: "8mb" }));
app.use(session({
  name: "amu.dorm.sid",
  store: new PgSession({ pool, tableName: "user_sessions", createTableIfMissing: true }),
  secret: process.env.SESSION_SECRET || "local-development-secret-change-before-deployment",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 1000 * 60 * 60 * 8
  }
}));

api.get("/health", async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", database: "connected" });
});

api.post("/auth/login", rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, skipSuccessfulRequests: true }), async (req, res) => {
  const body = req.body || {};
  const identifier = String(body.identifier || body.email || "").trim();
  const password = String(body.password || "");
  if (!identifier || !password) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "An account identifier and password are required." } });

  const lookup = identifier.includes("@") ? "lower(u.email) = lower($1)"
    : /^NSR\/\d{4}\/\d{2}$/i.test(identifier) ? "upper(s.student_number) = upper($1)"
      : "lower(u.username) = lower($1)";

  const result = await pool.query(
    `SELECT u.user_id, u.email, u.password_hash, u.display_name, u.role, u.account_status,
       s.student_id, s.student_number, s.student_status
     FROM users u LEFT JOIN students s ON s.user_id = u.user_id
     WHERE ${lookup}
     LIMIT 1`,
    [identifier]
  );
  const user = result.rows[0];
  const passwordMatches = user ? await bcrypt.compare(password, user.password_hash) : false;

  if (!user || user.account_status !== "active" || (user.role === "student" && user.student_status !== "active") || !passwordMatches) {
    return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "The account identifier or password is incorrect." } });
  }

  await new Promise((resolve, reject) => req.session.regenerate((error) => error ? reject(error) : resolve()));
  req.session.user = await loadIdentity(user.user_id);
  await new Promise((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));
  res.json({ user: req.session.user });
});

api.post("/auth/password", rateLimit({ windowMs: 15 * 60 * 1000, limit: 10 }), async (req, res) => {
  if (!req.session.user) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } });
  if (!await accountIsActive(req.session.user)) return res.status(401).json({ error: { code: "ACCOUNT_DISABLED", message: "This account is not active." } });
  const body = req.body || {};
  const currentPassword = String(body.currentPassword || "");
  const newPassword = String(body.newPassword || "");
  if (newPassword.length < 8) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Use a password with at least 8 characters." } });
  const result = await pool.query("SELECT password_hash FROM users WHERE user_id = $1", [req.session.user.userId]);
  if (!result.rows[0] || !await bcrypt.compare(currentPassword, result.rows[0].password_hash)) {
    return res.status(401).json({ error: { code: "INVALID_PASSWORD", message: "Current password is incorrect." } });
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await pool.query("UPDATE users SET password_hash = $1, updated_at = now() WHERE user_id = $2", [passwordHash, req.session.user.userId]);
  await revokeUserSessions(req.session.user.userId, req.sessionID);
  res.json({ ok: true });
});

api.get("/auth/me", async (req, res) => {
  if (!req.session.user) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } });
  if (!await accountIsActive(req.session.user)) {
    req.session.destroy(() => {});
    return res.status(401).json({ error: { code: "ACCOUNT_DISABLED", message: "This account is not active." } });
  }
  res.json({ user: await loadIdentity(req.session.user.userId) });
});

api.post("/auth/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) return res.status(500).json({ error: { code: "LOGOUT_FAILED", message: "Could not end the session." } });
    res.clearCookie("amu.dorm.sid", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
    res.status(204).end();
  });
});

api.use("/dashboard", async (req, res, next) => {
  if (!req.session.user) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } });
  if (!await accountIsActive(req.session.user)) {
    req.session.destroy(() => {});
    return res.status(401).json({ error: { code: "ACCOUNT_DISABLED", message: "This account is not active." } });
  }
  next();
});
api.use("/dashboard", createDashboardRouter());

app.use("/api/v1", api);
app.use((error, _req, res, _next) => {
  console.error(error);
  if (error.code === "23505" || error.code === "23503") {
    return res.status(409).json({ error: { code: "CONFLICT", message: "This change conflicts with an existing record." } });
  }
  if (error.code === "23514" || error.code === "22P02") {
    return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "One or more values are not valid." } });
  }
  res.status(500).json({ error: { code: "SERVER_ERROR", message: "The server could not complete the request." } });
});

export default app;
