import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { createSessionController } from "../controllers/sessionController.ts";
import type { SimulationService } from "../services/simulationService.ts";
import { HttpError } from "../utils/httpError.ts";

export function createSessionRoutes(simulation: SimulationService): Router {
  const controller = createSessionController(simulation);
  // Protects the free AI quota. Pausing and ending are never limited.
  const aiLimit = rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new HttpError(429, "RATE_LIMITED", "That's a lot of messages at once. Please wait a minute.", true)),
  });

  const router = Router();
  router.post("/start", aiLimit, controller.start);
  router.post("/:sessionId/message", aiLimit, controller.message);
  router.post("/:sessionId/pause", controller.pause);
  router.post("/:sessionId/resume", controller.resume);
  router.post("/:sessionId/end", controller.end);
  return router;
}
