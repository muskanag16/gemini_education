import { randomUUID } from "node:crypto";
import { AIError } from "../ai/provider.ts";
import { BREAK_MESSAGE, CRISIS_ENDED_MESSAGE, CRISIS_MESSAGE, DISTRESS_MESSAGE } from "../prompts/safety.ts";
import type { Feedback } from "../types/feedback.ts";
import type { Delivery, MargaretTurn, Reply, SafetyLevel, Session, TranscriptEntry, TurnResult } from "../types/session.ts";
import { HttpError } from "../utils/httpError.ts";
import type { FeedbackService } from "./feedbackService.ts";
import { type MargaretService, mergeMemory } from "./margaretService.ts";
import type { SafetyService } from "./safetyService.ts";
import type { SessionStore } from "./sessionStore.ts";
import { updateTrust } from "./trust.ts";

/** Owns the session rules: what is allowed when, and what gets recorded. */
export class SimulationService {
  constructor(
    private readonly store: SessionStore,
    private readonly margaret: MargaretService,
    private readonly safety: SafetyService,
    private readonly feedback: FeedbackService,
  ) {}

  get mode() {
    return this.margaret.mode;
  }

  async start() {
    const opening = await this.margaret.open().catch((error: unknown) => rethrowForStudent(error));
    const session = this.store.create();
    return { sessionId: session.id, status: session.status, mode: this.mode, openingMessage: record(session, opening) };
  }

  message(sessionId: string, clientMessageId: string, text: string, delivery?: Delivery): Promise<TurnResult> {
    const session = this.store.get(sessionId);

    const finished = session.completedTurns.get(clientMessageId);
    if (finished) return Promise.resolve(finished);
    if (session.currentTurn?.clientMessageId === clientMessageId) return session.currentTurn.result;

    if (session.status === "ended") throw new HttpError(409, "SESSION_ENDED", "This session has ended.");
    if (session.status === "paused") throw new HttpError(409, "SESSION_PAUSED", "The simulation is paused.");
    if (session.currentTurn) {
      throw new HttpError(409, "TURN_IN_PROGRESS", "Margaret is still answering. Please wait a moment.", true);
    }

    const controller = new AbortController();
    const student: TranscriptEntry = { id: clientMessageId, speaker: "student", text, delivery };
    const result = this.takeTurn(session, student, delivery, controller.signal).finally(() => {
      if (session.currentTurn?.controller === controller) session.currentTurn = null;
    });
    session.currentTurn = { clientMessageId, controller, result };
    return result;
  }

  pause(sessionId: string) {
    const session = this.store.get(sessionId);
    if (session.status === "ended") throw new HttpError(409, "SESSION_ENDED", "This session has ended.");
    session.status = "paused";
    session.currentTurn?.controller.abort();
    return { status: session.status, message: BREAK_MESSAGE };
  }

  resume(sessionId: string) {
    const session = this.store.get(sessionId);
    if (session.status === "ended") throw new HttpError(409, "SESSION_ENDED", "This session has ended.");
    if (session.crisis) {
      throw new HttpError(409, "SESSION_PAUSED", "Please speak with your trainer now. This session can't be continued.");
    }
    session.status = "active";
    return { status: session.status };
  }

  /** Can be called again if the report failed, or if the answer was lost on the way. */
  async end(sessionId: string): Promise<{ status: "ended"; feedback: Feedback }> {
    const session = this.store.get(sessionId);
    session.status = "ended";
    session.currentTurn?.controller.abort();
    if (session.crisis) return { status: "ended", feedback: { kind: "insufficient", message: CRISIS_ENDED_MESSAGE } };

    session.feedback ??= this.feedback.report(session.transcript).catch((error: unknown) => {
      session.feedback = null;
      return rethrowForStudent(error, "feedback");
    });
    return { status: "ended", feedback: await session.feedback };
  }

  /** Nothing is recorded unless the whole turn succeeds, so a failed message can be sent again safely. */
  private async takeTurn(session: Session, student: TranscriptEntry, delivery: Delivery | undefined, signal: AbortSignal): Promise<TurnResult> {
    // Both run at once to save time, but nothing Margaret says is used until the safety check has passed.
    const margaretStop = new AbortController();
    const margaretAnswer = this.margaret.respond(
      { transcript: [...session.transcript, student], memory: session.memory, trust: session.trust, delivery },
      AbortSignal.any([signal, margaretStop.signal]),
    );
    // A failure here is dealt with below, or does not matter because the session was paused.
    margaretAnswer.catch(() => {});

    let level: SafetyLevel;
    let turn: MargaretTurn;
    try {
      level = await this.safety.check(student.text, session.transcript, signal);
      if (signal.aborted) throw cancelled(session);
      if (level === "distress" || level === "crisis") return pauseForSafety(session, student.id, level);
      turn = await margaretAnswer;
    } catch (error) {
      if (!signal.aborted) rethrowForStudent(error);
      throw cancelled(session);
    } finally {
      margaretStop.abort();
    }
    if (signal.aborted) throw cancelled(session);

    session.transcript.push(student);
    session.trust = updateTrust(session.trust, turn.assessment, delivery);
    session.memory = mergeMemory(session.memory, turn.memoryUpdates);
    const result: TurnResult = { status: "active", safety: { level }, reply: record(session, turn) };
    session.completedTurns.set(student.id, result);
    return result;
  }
}

/** The message is left out of the transcript, so it is never scored and Margaret never refers to it. */
function pauseForSafety(session: Session, messageId: string, level: "distress" | "crisis"): TurnResult {
  session.status = "paused";
  session.crisis = level === "crisis";
  const message = session.crisis ? CRISIS_MESSAGE : DISTRESS_MESSAGE;
  const result: TurnResult = { status: "paused", safety: { level, message }, reply: null };
  session.completedTurns.set(messageId, result);
  return result;
}

function record(session: Session, turn: MargaretTurn): Reply {
  const reply = { id: randomUUID(), text: turn.reply, mood: turn.mood };
  session.transcript.push({ id: reply.id, speaker: "margaret", text: reply.text });
  return reply;
}

const cancelled = (session: Session) =>
  session.status === "ended"
    ? new HttpError(409, "SESSION_ENDED", "This session has ended.")
    : new HttpError(409, "SESSION_PAUSED", "The simulation is paused.");

function rethrowForStudent(error: unknown, waitingFor: "margaret" | "feedback" = "margaret"): never {
  if (!(error instanceof AIError)) throw error;
  const [slow, down] =
    waitingFor === "margaret"
      ? ["Margaret took too long to answer. Please try again.", "Margaret can't answer right now. Please try again in a moment."]
      : ["Your feedback took too long to prepare. Please try again.", "Your feedback couldn't be prepared. Please try again in a moment."];
  if (error.reason === "timeout") throw new HttpError(504, "AI_TIMEOUT", slow, true);
  throw new HttpError(502, "AI_UNAVAILABLE", down, true);
}
