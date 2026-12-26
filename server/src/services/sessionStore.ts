import { randomUUID } from "node:crypto";
import type { Session } from "../types/session.ts";
import { HttpError } from "../utils/httpError.ts";
import { STARTING_TRUST } from "./trust.ts";

const IDLE_LIMIT_MS = 60 * 60 * 1000;
const MAX_SESSIONS = 500;

/** Sessions live in memory only and disappear when idle or when the server stops. */
export class SessionStore {
  private readonly sessions = new Map<string, Session>();

  constructor(private readonly now: () => number = Date.now) {}

  create(): Session {
    this.removeIdle();
    if (this.sessions.size >= MAX_SESSIONS) {
      throw new HttpError(503, "AI_UNAVAILABLE", "The simulator is busy. Please try again shortly.", true);
    }
    const session: Session = {
      id: randomUUID(),
      status: "active",
      crisis: false,
      transcript: [],
      memory: [],
      trust: STARTING_TRUST,
      lastUsedAt: this.now(),
      completedTurns: new Map(),
      currentTurn: null,
      feedback: null,
    };
    this.sessions.set(session.id, session);
    return session;
  }

  get(id: string): Session {
    this.removeIdle();
    const session = this.sessions.get(id);
    if (!session) {
      throw new HttpError(404, "SESSION_NOT_FOUND", "This session has expired. Please start a new simulation.");
    }
    session.lastUsedAt = this.now();
    return session;
  }

  delete(id: string): void {
    this.sessions.delete(id);
  }

  private removeIdle(): void {
    for (const [id, session] of this.sessions) {
      if (this.now() - session.lastUsedAt > IDLE_LIMIT_MS) this.sessions.delete(id);
    }
  }
}
