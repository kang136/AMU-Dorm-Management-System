import pg from "pg";

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl:
    process.env.DATABASE_SSL === "true"
      ? { rejectUnauthorized: false }
      : undefined,
});

export async function revokeUserSessions(userId, keepSessionId = null) {
  await pool.query(
    `DELETE FROM user_sessions WHERE sess->'user'->>'userId' = $1
     AND ($2::text IS NULL OR sid <> $2)`,
    [String(userId), keepSessionId],
  );
}

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error.message);
});
