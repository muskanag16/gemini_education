import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { HttpError } from "../utils/httpError.ts";

export const notFound: RequestHandler = () => {
  throw new HttpError(404, "NOT_FOUND", "That address does not exist.");
};

function toHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;
  if (error instanceof ZodError) {
    return new HttpError(400, "VALIDATION_ERROR", error.issues[0]?.message ?? "Invalid request.");
  }
  // express.json() raises these with a 4xx status for malformed or oversized bodies.
  if (error instanceof Error && "status" in error && typeof error.status === "number" && error.status < 500) {
    return new HttpError(400, "VALIDATION_ERROR", "The request could not be read.");
  }
  console.error("Unexpected error:", error);
  return new HttpError(500, "INTERNAL_ERROR", "Something went wrong. Please try again.", true);
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const { status, code, message, retryable } = toHttpError(error);
  res.status(status).json({ error: { code, message, retryable } });
};
