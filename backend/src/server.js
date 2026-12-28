import "dotenv/config";
import app from "./app.js";
import { pool } from "./db.js";

const port = Number(process.env.PORT || 4000);
const server = app.listen(port, () => {
  console.log(`AMU Dorm API listening at http://localhost:${port}`);
});

async function stop() {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
