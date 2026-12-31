import { Router } from "express";
import { requireActiveUser } from "../middleware/requireActiveUser.js";
import { createDashboardRouter } from "./dashboardRoutes.js";
import { createAuthRouter } from "./authRoutes.js";
import { createHealthRouter } from "./healthRoutes.js";

export function createApiRouter() {
  const router = Router();

  router.use("/health", createHealthRouter());
  router.use("/auth", createAuthRouter());
  router.use("/dashboard", requireActiveUser, createDashboardRouter());

  return router;
}
