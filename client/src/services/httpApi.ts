import type { Feedback } from "../types";
import { ApiError, type SimulationApi } from "./api";

async function post<T>(path: string, signal: AbortSignal, body: object = {}): Promise<T> {
  const response = await fetch(`/api/session${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok || data === null) throw toApiError(data);
  return data as T;
}

function toApiError(data: unknown): ApiError {
  const error = (data as { error?: { message?: string; code?: string; retryable?: boolean } } | null)?.error;
  return new ApiError(
    error?.message ?? "The simulator isn't responding. Please try again.",
    error?.code ?? "UNKNOWN",
    error?.retryable ?? true,
  );
}

export const httpApi: SimulationApi = {
  start: (signal) => post("/start", signal),
  sendMessage: (id, turn, signal) => post(`/${id}/message`, signal, turn),
  pause: (id, signal) => post(`/${id}/pause`, signal),
  resume: async (id, signal) => {
    await post(`/${id}/resume`, signal);
  },
  end: async (id, signal) => (await post<{ feedback: Feedback }>(`/${id}/end`, signal)).feedback,
};
