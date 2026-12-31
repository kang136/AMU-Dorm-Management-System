import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
  changePassword,
  getCurrentUser,
  login,
  logout,
} from "../Controllers/authController.js";

export function createAuthRouter() {
  const router = Router();

  router.post(
    "/login",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 20,
      skipSuccessfulRequests: true,
    }),
    login,
  );
  router.post(
    "/password",
    rateLimit({ windowMs: 15 * 60 * 1000, limit: 10 }),
    changePassword,
  );
  router.get("/me", getCurrentUser);
  router.post("/logout", logout);

  return router;
}
