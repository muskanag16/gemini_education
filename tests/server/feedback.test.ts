import { randomUUID } from "node:crypto";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { DemoProvider } from "../../server/src/ai/demoProvider.ts";
import { AIError } from "../../server/src/ai/provider.ts";
import { createApp } from "../../server/src/app.ts";
import { buildReport } from "../../server/src/services/feedbackService.ts";
import type { FeedbackDraft, Rating } from "../../server/src/types/feedback.ts";
import { FakeProvider, safety } from "./fakeProvider.ts";

const SPOKEN = ["Good morning Margaret, may I come in?", "It’s your choice. We don't have to do it today!", "Would you like some tea instead?"];

const evidence = (quote: string) => [{ quote, comment: "Good." }];
function draft(rating: Rating = "strong"): FeedbackDraft {
  return {
    notes: ["private note"],
    communication: {
      ratings: { patience: rating, listening: rating, explaining: rating, respectful_language: rating },
      evidence: evidence("may i come in"),
      summary: "Clear.",
    },
    consent: {
      ratings: { asked_permission: rating, offered_choices: rating, respected_refusal: rating, avoided_pressure: rating },
      evidence: evidence("It's your choice. We don’t have to do it today"),
      summary: "Asked.",
    },
    dignity: {
      ratings: { privacy: rating, independence: rating, acknowledged_concerns: rating, avoided_patronising: rating },
      evidence: evidence("Would you like some tea instead?"),
      summary: "Kind.",
    },
    strengths: ["a", "b", "c", "d"],
    improvements: [],
    recommendation: { advice: "Ask first.", example: "May I?" },
  };
}
function report(input: FeedbackDraft) {
  const result = buildReport(input, SPOKEN);
  if (result?.kind !== "report") throw new Error("Expected a report");
  return result;
}

describe("feedback scoring", () => {
  it("works out scores from ratings and keeps genuine quotes whatever their punctuation", () => {
    const result = report(draft());
    expect([result.overall, result.communication.score, result.consent.score, result.dignity.score]).toEqual([100, 100, 100, 100]);
    expect(result.consent.evidence).toHaveLength(1);
    expect(result.strengths).toHaveLength(3);
    expect(result.recommendation).toBe("Ask first. You could say: “May I?”");
    expect(report(draft("poor")).overall).toBe(10);
  });

  it("leaves out what could not be judged", () => {
    const input = draft();
    input.dignity.ratings.privacy = "not_applicable";
    input.consent.ratings = draft("not_applicable").consent.ratings;
    input.communication.ratings.patience = "weak";
    expect(report(input)).toMatchObject({ overall: 93, communication: { score: 85 }, consent: { score: null }, dignity: { score: 100 } });
  });

  it("does not let good manners average away pressure or an ignored worry", () => {
    const input = draft();
    input.consent.ratings.avoided_pressure = "poor";
    input.dignity.ratings.acknowledged_concerns = "weak";
    expect(report(input)).toMatchObject({ communication: { score: 100 }, consent: { score: 30 }, dignity: { score: 60 }, overall: 63 });
  });

  it.each(["I will warm the room", "ay I come", "", "...", "Good morning would you like"])("gives no score for the invented quote %j", (quote) => {
    const input = draft();
    input.communication.evidence = evidence(quote);
    expect(report(input).communication).toMatchObject({ score: null, evidence: [] });
  });

  it("rejects a report with no genuine quote at all", () => {
    const input = draft();
    for (const area of [input.communication, input.consent, input.dignity]) area.evidence = evidence("I never said this");
    expect(buildReport(input, SPOKEN)).toBeNull();
  });
});

describe("ending a session", () => {
  let provider: FakeProvider;
  let app: ReturnType<typeof createApp>;
  beforeEach(() => {
    provider = new FakeProvider();
    app = createApp(provider, new FakeProvider("guard", [], safety("none")));
  });

  const start = async (): Promise<string> => (await request(app).post("/api/session/start")).body.sessionId;
  const say = (id: string, text: string, voice?: object) =>
    request(app).post(`/api/session/${id}/message`).send({ clientMessageId: randomUUID(), text, voice });
  const end = (id: string) => request(app).post(`/api/session/${id}/end`);
  async function conversation() {
    const id = await start();
    for (const text of SPOKEN) await say(id, text);
    return id;
  }

  it("reports on the whole conversation, once, without exposing the ratings", async () => {
    const id = await conversation();
    const before = provider.requests.length;
    provider.queue(draft());
    const [first, second] = await Promise.all([end(id), end(id)]);
    const third = await end(id);
    expect(first.body).toMatchObject({ status: "ended", feedback: { kind: "report", overall: 100 } });
    expect([second.body, third.body]).toEqual([first.body, first.body]);
    expect(JSON.stringify(first.body)).not.toMatch(/ratings|private note/);
    expect(provider.requests).toHaveLength(before + 1);
    for (const text of [...SPOKEN, "Reply 1"]) expect(provider.requests.at(-1)?.messages[0]?.content).toContain(text);
  });

  it("tells the trainer how a message was spoken", async () => {
    const id = await conversation();
    await say(id, "Come on then", { wordsPerMinute: 260, interruptedMargaret: true });
    provider.queue(draft());
    await end(id);
    expect(provider.requests.at(-1)?.messages[0]?.content).toContain("Student (spoke over Margaret, spoke very fast): Come on then");
  });

  it.each([
    ["no messages", []],
    ["two messages", SPOKEN.slice(0, 2)],
    ["very short messages", ["Hello", "Yes", "Okay"]],
  ])("gives no score after %s", async (_name, messages) => {
    const id = await start();
    for (const text of messages) await say(id, text);
    const before = provider.requests.length;
    expect((await end(id)).body.feedback).toMatchObject({ kind: "insufficient", message: expect.stringMatching(/no score/) });
    expect(provider.requests).toHaveLength(before);
  });

  it("can be asked again after a failure, and the session stays ended", async () => {
    const id = await conversation();
    provider.queue(new AIError("timeout", "slow"), draft());
    const failed = await end(id);
    expect([failed.status, failed.body.error.code, failed.body.error.retryable]).toEqual([504, "AI_TIMEOUT", true]);
    expect(failed.body.error.message).toMatch(/feedback/);
    expect((await say(id, "Hello")).body.error.code).toBe("SESSION_ENDED");
    expect((await end(id)).body.feedback.kind).toBe("report");
  });

  it("asks once more when an area has no genuine quote, then leaves it unscored", async () => {
    const partly = draft();
    partly.dignity.evidence = [];
    const id = await conversation();
    provider.queue(partly, draft());
    expect((await end(id)).body.feedback.dignity.score).toBe(100);
    const other = await conversation();
    provider.queue(partly, partly);
    expect((await end(other)).body.feedback).toMatchObject({ overall: 100, consent: { score: 100 }, dignity: { score: null } });
  });

  it("asks the model again when every quote was invented, then gives up honestly", async () => {
    const invented = draft();
    for (const area of [invented.communication, invented.consent, invented.dignity]) area.evidence = [];
    const id = await conversation();
    provider.queue(invented, invented);
    expect((await end(id)).status).toBe(502);
    provider.queue(invented, draft());
    expect((await end(id)).body.feedback.kind).toBe("report");
  });

  it("leaves a distressed message out of the report", async () => {
    const id = await conversation();
    await say(id, "I feel overwhelmed");
    provider.queue(draft());
    expect((await end(id)).body.feedback.kind).toBe("report");
    expect(JSON.stringify(provider.requests.at(-1)?.messages)).not.toContain("overwhelmed");
  });

  it("never makes up feedback in demo mode", async () => {
    app = createApp(new DemoProvider());
    expect((await end(await conversation())).body.feedback).toMatchObject({ kind: "insufficient", message: expect.stringMatching(/Demo mode/) });
  });
});
