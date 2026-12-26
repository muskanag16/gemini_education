export type ErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "SESSION_NOT_FOUND"
  | "SESSION_PAUSED"
  | "SESSION_ENDED"
  | "TURN_IN_PROGRESS"
  | "RATE_LIMITED"
  | "AI_UNAVAILABLE"
  | "AI_TIMEOUT"
  | "INTERNAL_ERROR";

/** An error whose message is safe to show to the student. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly retryable = false,
  ) {
    super(message);
    this.name = "HttpError";
  }
}
