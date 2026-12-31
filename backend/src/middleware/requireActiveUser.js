import { pool } from "../config/db.js";

export async function accountIsActive(user) {
  const result = await pool.query(
    `SELECT u.account_status, u.role, s.student_status FROM users u
     LEFT JOIN students s ON s.user_id = u.user_id WHERE u.user_id = $1`,
    [user.userId],
  );
  const account = result.rows[0];
  return Boolean(
    account &&
      account.account_status === "active" &&
      account.role === user.role &&
      (user.role !== "student" || account.student_status === "active"),
  );
}

export async function requireActiveUser(req, res, next) {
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
  next();
}
