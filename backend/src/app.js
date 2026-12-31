import "dotenv/config";
import connectPgSimple from "connect-pg-simple";
import cors from "cors";
import express from "express";
import session from "express-session";
import helmet from "helmet";
import { pool } from "./config/db.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { createApiRouter } from "./routes/apiRoutes.js";

const app = express();
const PgSession = connectPgSimple(session);

app.disable("x-powered-by");
app.use(helmet());
app.use(
  cors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
  }),
);
app.use(express.json({ limit: "8mb" }));
app.use(
  session({
    name: "amu.dorm.sid",
    store: new PgSession({
      pool,
      tableName: "user_sessions",
      createTableIfMissing: true,
    }),
    secret:
      process.env.SESSION_SECRET ||
      "local-development-secret-change-before-deployment",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60 * 8,
    },
  }),
);

app.use("/api/v1", createApiRouter());
app.use(errorHandler);

export default app;
