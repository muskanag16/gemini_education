import type { RequestHandler } from "express";
import { z } from "zod";
import type { SimulationService } from "../services/simulationService.ts";

const paramsSchema = z.object({ sessionId: z.uuid("Invalid session ID.") });
const messageSchema = z.object({
  clientMessageId: z.uuid("Invalid message ID."),
  text: z.string("Please say or type something.").trim().min(1, "Please say or type something.").max(1000, "That message is too long."),
  voice: z
    .object({ wordsPerMinute: z.number().min(0).max(1000).nullable(), interruptedMargaret: z.boolean() })
    .optional(),
});

export function createSessionController(simulation: SimulationService) {
  const sessionId = (params: unknown) => paramsSchema.parse(params).sessionId;

  return {
    start: async (_req, res) => {
      res.status(201).json(await simulation.start());
    },
    message: async (req, res) => {
      const { clientMessageId, text, voice } = messageSchema.parse(req.body);
      res.json(await simulation.message(sessionId(req.params), clientMessageId, text, voice));
    },
    pause: (req, res) => {
      res.json(simulation.pause(sessionId(req.params)));
    },
    resume: (req, res) => {
      res.json(simulation.resume(sessionId(req.params)));
    },
    end: async (req, res) => {
      res.json(await simulation.end(sessionId(req.params)));
    },
  } satisfies Record<string, RequestHandler>;
}
