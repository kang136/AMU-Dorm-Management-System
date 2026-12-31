import "dotenv/config";
import bcrypt from "bcryptjs";
import { pool } from "../config/db.js";

const demoPassword = process.env.DEMO_PASSWORD || "DormDemo123!";
const accounts = [
  { email: "administrator@amu.edu.et", username: "administrator", name: "Dormitory Administrator", role: "administrator" },
  { email: "proctor@amu.edu.et", username: "maleproctor2", name: "Male Proctor", role: "proctor" },
  { email: "femaleproctor@amu.edu.et", username: "femaleproctor1", name: "Female Proctor", role: "proctor" },
  { email: "maintenance@amu.edu.et", username: "maintenance01", name: "Maintenance Staff", role: "maintenance" }
];

async function getOrCreateUser(account, passwordHash) {
  const existing = await pool.query("SELECT user_id FROM users WHERE lower(email) = lower($1)", [account.email]);
  if (existing.rows[0]) {
    return existing.rows[0].user_id;
  }
  const inserted = await pool.query(
    `INSERT INTO users (email, username, password_hash, display_name, role)
     VALUES ($1, $2, $3, $4, $5) RETURNING user_id`,
    [account.email, account.username, passwordHash, account.name, account.role]
  );
  return inserted.rows[0].user_id;
}

async function ensureBlock({ code, name, campus, genderPolicy }) {
  const result = await pool.query(
    `INSERT INTO dormitories (code, name, campus, gender_policy)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, campus = EXCLUDED.campus,
       gender_policy = EXCLUDED.gender_policy, updated_at = now()
     RETURNING dormitory_id`, [code, name, campus, genderPolicy]
  );
  return result.rows[0].dormitory_id;
}

async function ensureRoom(dormitoryId, roomNumber, floor) {
  const result = await pool.query(
    `INSERT INTO rooms (dormitory_id, room_number, floor_number)
     VALUES ($1, $2, $3)
     ON CONFLICT (dormitory_id, room_number) DO UPDATE SET floor_number = EXCLUDED.floor_number
     RETURNING room_id`, [dormitoryId, roomNumber, floor]
  );
  const roomId = result.rows[0].room_id;
  for (let bedNumber = 1; bedNumber <= 6; bedNumber += 1) {
    const bedLabel = `Bed ${String(bedNumber).padStart(2, "0")}`;
    await pool.query(
      `INSERT INTO beds (room_id, bed_label) VALUES ($1, $2)
       ON CONFLICT (room_id, bed_label) DO NOTHING`, [roomId, bedLabel]
    );
  }
}

async function seed() {
  const passwordHash = await bcrypt.hash(demoPassword, 12);
  const users = {};
  for (const account of accounts) users[account.username] = await getOrCreateUser(account, passwordHash);

  const blockA = await ensureBlock({ code: "A", name: "Block A", campus: "Main Campus", genderPolicy: "male" });
  const blockB = await ensureBlock({ code: "B", name: "Block B", campus: "Main Campus", genderPolicy: "female" });
  const blocks = [
    { code: "A", id: blockA },
    { code: "B", id: blockB }
  ];

  for (const block of blocks) {
    for (let floor = 0; floor < 4; floor += 1) {
      for (let number = 1; number <= 12; number += 1) {
        const roomNumber = floor === 0
          ? `G${String(number).padStart(2, "0")}`
          : `${floor}${String(number).padStart(2, "0")}`;
        await ensureRoom(block.id, roomNumber, floor);
      }
    }
  }

  await pool.query("DELETE FROM dormitory_proctors WHERE user_id = ANY($1::bigint[])", [[users.maleproctor2, users.femaleproctor1]]);
  await pool.query(
    `INSERT INTO dormitory_proctors (dormitory_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [blockA, users.maleproctor2]
  );
  await pool.query(
    `INSERT INTO dormitory_proctors (dormitory_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [blockB, users.femaleproctor1]
  );
  for (const blockId of [blockA, blockB]) {
    await pool.query(
      `INSERT INTO maintenance_staff_blocks (user_id, dormitory_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [users.maintenance01, blockId]
    );
  }

  await pool.query(
    `UPDATE complaints c SET assigned_to_user_id = eligible.user_id, updated_at = now()
     FROM rooms r,
     LATERAL (SELECT msb.user_id FROM maintenance_staff_blocks msb
       JOIN users u ON u.user_id = msb.user_id AND u.role = 'maintenance' AND u.account_status = 'active'
       WHERE msb.dormitory_id = r.dormitory_id ORDER BY msb.assigned_at, msb.user_id LIMIT 1) eligible
     WHERE c.room_id = r.room_id AND c.verified_by_user_id IS NOT NULL
       AND c.complaint_status IN ('under_review', 'resolved') AND c.assigned_to_user_id IS NULL`
  );
  await pool.query(
    `UPDATE maintenance_jobs mj SET assigned_to_user_id = c.assigned_to_user_id, updated_at = now()
     FROM complaints c WHERE mj.complaint_id = c.complaint_id AND mj.assigned_to_user_id IS NULL
       AND c.assigned_to_user_id IS NOT NULL`
  );

  console.log("Dormitory structure is ready: Block A and Block B, 4 floors, 12 rooms per floor, 6 beds per room.");
  console.log("No student rows were created. Register real students in the Administrator dashboard.");
  console.log(`Staff demo password: ${demoPassword}`);
  for (const account of accounts) {
    const result = await pool.query("SELECT username FROM users WHERE user_id = $1", [users[account.username]]);
    console.log(`${account.role}: ${result.rows[0].username} (${account.email})`);
  }
}

try {
  await seed();
} catch (error) {
  console.error("Could not seed demo data:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
