import express from "express";
import type { LLMProvider } from "./ai/provider.ts";
import { errorHandler, notFound } from "./middleware/errorHandler.ts";
import { createSessionRoutes } from "./routes/sessionRoutes.ts";
import { FeedbackService } from "./services/feedbackService.ts";
import { MargaretService } from "./services/margaretService.ts";
import { SafetyService } from "./services/safetyService.ts";
import { SessionStore } from "./services/sessionStore.ts";
import { SimulationService } from "./services/simulationService.ts";

export function createApp(provider: LLMProvider, safetyProvider: LLMProvider = provider) {
  const simulation = new SimulationService(
    new SessionStore(),
    new MargaretService(provider),
    new SafetyService(safetyProvider),
    new FeedbackService(provider),
  );
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "10kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", mode: simulation.mode });
  });
  app.use("/api/session", createSessionRoutes(simulation));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
