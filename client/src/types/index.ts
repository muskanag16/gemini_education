export type Mood = "content" | "unsure" | "anxious" | "upset";
export type SafetyLevel = "none" | "frustration" | "distress" | "crisis";
export type Mode = "live" | "demo";

export interface Reply {
  id: string;
  text: string;
  mood: Mood;
}

export interface StartResponse {
  sessionId: string;
  mode: Mode;
  openingMessage: Reply;
}

export interface TurnResponse {
  status: "active" | "paused";
  safety: { level: SafetyLevel; message?: string };
  reply: Reply | null;
}

/** How a spoken message was delivered. */
export interface Delivery {
  wordsPerMinute: number | null;
  interruptedMargaret: boolean;
}

export interface StudentTurn {
  clientMessageId: string;
  text: string;
  voice?: Delivery;
}

export interface Evidence {
  quote: string;
  comment: string;
}

export interface FeedbackArea {
  /** Null when the conversation gave nothing to judge. */
  score: number | null;
  summary: string;
  evidence: Evidence[];
}

export type Feedback =
  | { kind: "insufficient"; message: string }
  | {
      kind: "report";
      overall: number;
      communication: FeedbackArea;
      consent: FeedbackArea;
      dignity: FeedbackArea;
      strengths: string[];
      improvements: string[];
      recommendation: string;
    };

export interface ChatMessage {
  id: string;
  speaker: "student" | "margaret";
  text: string;
  voice?: Delivery;
  failed?: boolean;
}

export interface Pause {
  level: "break" | "distress" | "crisis";
  message: string;
}
