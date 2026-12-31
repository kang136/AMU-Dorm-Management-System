import { Router } from "express";
import { getHealth } from "../Controllers/healthController.js";

export function createHealthRouter() {
  const router = Router();
  router.get("/", getHealth);
  return router;
}
