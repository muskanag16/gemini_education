import { useCallback, useEffect, useReducer, useRef } from "react";
import { ApiError, type SimulationApi } from "../services/api";
import type { ChatMessage, Delivery, Feedback, Mode, Mood, Pause, StartResponse, StudentTurn, TurnResponse } from "../types";

type Busy = "starting" | "replying" | "pausing" | "resuming" | "ending" | null;

export interface SimulationState {
  screen: "welcome" | "simulation" | "feedback";
  sessionId: string | null;
  mode: Mode | null;
  messages: ChatMessage[];
  mood: Mood;
  pause: Pause | null;
  feedback: Feedback | null;
  /** The session is over but its feedback has not arrived. Only asking again is possible. */
  awaitingFeedback: boolean;
  /** The server no longer knows this session, so only a fresh start is possible. */
  expired: boolean;
  busy: Busy;
  error: string | null;
}

type Action =
  | { type: "busy"; busy: Busy }
  | { type: "started"; response: StartResponse }
  | { type: "sending"; turn: StudentTurn }
  | { type: "replied"; response: TurnResponse }
  | { type: "sendFailed"; clientMessageId: string; error: string }
  | { type: "paused"; pause: Pause }
  | { type: "resumed" }
  | { type: "ended"; feedback: Feedback }
  | { type: "endFailed"; error: string }
  | { type: "expired"; error: string }
  | { type: "failed"; error: string }
  | { type: "reset" };

const initialState: SimulationState = {
  screen: "welcome",
  sessionId: null,
  mode: null,
  messages: [],
  mood: "unsure",
  pause: null,
  feedback: null,
  awaitingFeedback: false,
  expired: false,
  busy: null,
  error: null,
};

function reducer(state: SimulationState, action: Action): SimulationState {
  switch (action.type) {
    case "busy": {
      // Taking a break cancels a reply in progress, so offer to send that message again.
      const cancelled = action.busy === "pausing" && state.busy === "replying" ? state.messages.at(-1)?.id : undefined;
      const messages = cancelled ? state.messages.map((m) => (m.id === cancelled ? { ...m, failed: true } : m)) : state.messages;
      return { ...state, messages, busy: action.busy, error: null };
    }
    case "started": {
      const { sessionId, mode, openingMessage } = action.response;
      return {
        ...initialState,
        screen: "simulation",
        sessionId,
        mode,
        mood: openingMessage.mood,
        messages: [{ id: openingMessage.id, speaker: "margaret", text: openingMessage.text }],
      };
    }
    case "sending": {
      const { clientMessageId: id, text, voice } = action.turn;
      return {
        ...state,
        busy: "replying",
        error: null,
        messages: [...state.messages.filter((m) => m.id !== id), { id, speaker: "student", text, voice }],
      };
    }
    case "replied": {
      const { status, safety, reply } = action.response;
      if (status === "paused") {
        const level = safety.level === "crisis" ? "crisis" : "distress";
        return { ...state, busy: null, pause: { level, message: safety.message ?? "" } };
      }
      if (!reply) return { ...state, busy: null };
      return {
        ...state,
        busy: null,
        mood: reply.mood,
        messages: [...state.messages, { id: reply.id, speaker: "margaret", text: reply.text }],
      };
    }
    case "sendFailed":
      return {
        ...state,
        busy: null,
        error: action.error,
        messages: state.messages.map((m) => (m.id === action.clientMessageId ? { ...m, failed: true } : m)),
      };
    case "paused":
      return { ...state, busy: null, pause: action.pause };
    case "resumed":
      return { ...state, busy: null, pause: null };
    case "ended":
      return { ...state, busy: null, pause: null, screen: "feedback", feedback: action.feedback };
    case "endFailed": {
      // The crisis message must stay on screen whatever happens.
      const pause = state.pause?.level === "crisis" ? state.pause : null;
      return { ...state, busy: null, pause, awaitingFeedback: true, error: action.error };
    }
    case "expired":
      // After a crisis there is nothing to restart, so keep the safety message in view.
      return state.pause?.level === "crisis"
        ? { ...initialState, screen: "feedback", feedback: { kind: "insufficient", message: state.pause.message } }
        : { ...state, busy: null, pause: null, awaitingFeedback: false, expired: true, error: action.error };
    case "failed":
      return { ...state, busy: null, error: action.error };
    case "reset":
      return initialState;
  }
}

const describe = (error: unknown) =>
  error instanceof ApiError ? error.message : "We couldn't reach the simulator. Please check your connection and try again.";

export function useSimulation(api: SimulationApi) {
  const [state, dispatch] = useReducer(reducer, initialState);
  // One request at a time. Aborting it also guarantees its result is never applied.
  const current = useRef<AbortController | null>(null);

  useEffect(() => () => current.current?.abort(), []);

  const run = useCallback(
    async <T,>(
      request: (signal: AbortSignal) => Promise<T>,
      onSuccess: (result: T) => Action,
      onError: (message: string) => Action = (error) => ({ type: "failed", error }),
      replaceCurrent = false,
    ) => {
      if (current.current && !replaceCurrent) return;
      current.current?.abort();
      const controller = new AbortController();
      current.current = controller;
      let action: Action;
      try {
        action = onSuccess(await request(controller.signal));
      } catch (error) {
        const expired = error instanceof ApiError && error.code === "SESSION_NOT_FOUND";
        action = expired ? { type: "expired", error: error.message } : onError(describe(error));
      }
      if (controller.signal.aborted) return;
      current.current = null;
      dispatch(action);
    },
    [],
  );

  const { sessionId } = state;

  const start = useCallback(() => {
    if (current.current) return;
    dispatch({ type: "busy", busy: "starting" });
    void run((signal) => api.start(signal), (response) => ({ type: "started", response }));
  }, [api, run]);

  const submit = useCallback(
    (turn: StudentTurn) => {
      if (!sessionId || current.current) return;
      dispatch({ type: "sending", turn });
      void run(
        (signal) => api.sendMessage(sessionId, turn, signal),
        (response) => ({ type: "replied", response }),
        (error) => ({ type: "sendFailed", clientMessageId: turn.clientMessageId, error }),
      );
    },
    [api, run, sessionId],
  );

  const send = useCallback((text: string, voice?: Delivery) => submit({ clientMessageId: crypto.randomUUID(), text, voice }),
    [submit],
 );

  /** Re-sends with the same ID, so the server never counts the message twice. */
  const retry = useCallback((message: ChatMessage) => submit({ clientMessageId: message.id, text: message.text, voice: message.voice }),
    [submit],
 );

  // Taking a break and ending are always allowed, even while Margaret is replying.
  const pause = useCallback(() => {
    if (!sessionId) return;
    dispatch({ type: "busy", busy: "pausing" });
    void run(
      (signal) => api.pause(sessionId, signal),
      ({ message }) => ({ type: "paused", pause: { level: "break", message } }),
      undefined,
      true,
    );
  }, [api, run, sessionId]);

  const resume = useCallback(() => {
    if (!sessionId || current.current) return;
    dispatch({ type: "busy", busy: "resuming" });
    void run((signal) => api.resume(sessionId, signal), () => ({ type: "resumed" }));
  }, [api, run, sessionId]);

  const end = useCallback(() => {
    if (!sessionId) return;
    dispatch({ type: "busy", busy: "ending" });
    void run(
      (signal) => api.end(sessionId, signal),
      (feedback) => ({ type: "ended", feedback }),
      (error) => ({ type: "endFailed", error }),
      true,
    );
  }, [api, run, sessionId]);

  const reset = useCallback(() => {
    current.current?.abort();
    current.current = null;
    dispatch({ type: "reset" });
  }, []);

  return { state, start, send, retry, pause, resume, end, reset };
}

export type Simulation = ReturnType<typeof useSimulation>;
