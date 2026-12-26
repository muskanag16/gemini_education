import type { Feedback, StartResponse, StudentTurn, TurnResponse } from "../types";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface SimulationApi {
  start(signal: AbortSignal): Promise<StartResponse>;
  sendMessage(sessionId: string, turn: StudentTurn, signal: AbortSignal): Promise<TurnResponse>;
  pause(sessionId: string, signal: AbortSignal): Promise<{ message: string }>;
  resume(sessionId: string, signal: AbortSignal): Promise<void>;
  end(sessionId: string, signal: AbortSignal): Promise<Feedback>;
}
