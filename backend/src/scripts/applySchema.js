import "dotenv/config";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { pool } from "../config/db.js";

const schemaPath = new URL("../../database/schema.sql", import.meta.url);
const schema = await readFile(fileURLToPath(schemaPath), "utf8");
const migrationPath = new URL("../../database/migrations/001_complaint_workflow_and_student_accounts.sql", import.meta.url);
const migration = await readFile(fileURLToPath(migrationPath), "utf8");
const requestMigrationPath = new URL("../../database/migrations/002_proctor_request_workflow.sql", import.meta.url);
const requestMigration = await readFile(fileURLToPath(requestMigrationPath), "utf8");
const requestDecisionMigrationPath = new URL("../../database/migrations/003_request_decisions.sql", import.meta.url);
const requestDecisionMigration = await readFile(fileURLToPath(requestDecisionMigrationPath), "utf8");
const blocksAndStaffMigrationPath = new URL("../../database/migrations/004_blocks_staff_and_profiles.sql", import.meta.url);
const blocksAndStaffMigration = await readFile(fileURLToPath(blocksAndStaffMigrationPath), "utf8");

try {
  const existing = await pool.query("SELECT to_regclass('public.users') AS users_table");
  if (!existing.rows[0].users_table) await pool.query(schema);
  await pool.query(migration);
  await pool.query(requestMigration);
  await pool.query(requestDecisionMigration);
  await pool.query(blocksAndStaffMigration);
  console.log("Database schema created.");
} catch (error) {
  console.error("Could not apply schema:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
