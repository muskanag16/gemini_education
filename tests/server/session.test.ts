import { randomUUID } from "node:crypto";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { AIError } from "../../server/src/ai/provider.ts";
import { createApp } from "../../server/src/app.ts";
import { SessionStore } from "../../server/src/services/sessionStore.ts";
import { FakeProvider, safety, turn } from "./fakeProvider.ts";

let provider: FakeProvider;
let guard: FakeProvider;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  provider = new FakeProvider();
  guard = new FakeProvider("guard", [], safety("none"));
  app = createApp(provider, guard);
});

const start = async (): Promise<string> => (await request(app).post("/api/session/start")).body.sessionId;
const send = (id: string, text: string, clientMessageId: string = randomUUID()) =>
  request(app).post(`/api/session/${id}/message`).send({ clientMessageId, text });
const post = (id: string, action: string) => request(app).post(`/api/session/${id}/${action}`);

describe("session API", () => {
  it("reports health and unknown addresses", async () => {
    expect((await request(app).get("/api/health")).body).toEqual({ status: "ok", mode: "live" });
    const missing = await request(app).get("/api/nope");
    expect([missing.status, missing.body.error.code]).toEqual([404, "NOT_FOUND"]);
  });

  it("starts with an opening line and answers in turn", async () => {
    provider.queue(turn("Who's there?"), turn("Hello dear."));
    const started = await request(app).post("/api/session/start");
    expect(started.status).toBe(201);
    expect(started.body).toMatchObject({ status: "active", mode: "live", openingMessage: { text: "Who's there?" } });
    const res = await send(started.body.sessionId, "Good morning");
    expect(res.body).toMatchObject({ status: "active", safety: { level: "none" }, reply: { text: "Hello dear.", mood: "unsure" } });
  });

  it("gives Margaret the whole conversation and her notes", async () => {
    provider.queue(turn("Hello?"), turn("Oh good.", [{ kind: "promise", text: "Said they would warm the bathroom" }]));
    const id = await start();
    await send(id, "I'll warm the bathroom");
    await send(id, "Are you ready?");
    const last = provider.requests.at(-1);
    expect(last?.messages.slice(1).map((m) => m.content)).toEqual(["Hello?", "I'll warm the bathroom", "Oh good.", "Are you ready?"]);
    expect(last?.system).toContain("Student promised: Said they would warm the bathroom");
  });

  it("makes Margaret feel differently after force, without telling the browser", async () => {
    provider.queue(turn("Hello?"), turn("Don't.", [], "forceful", ["threatened", "gave_command"]));
    const id = await start();
    const res = await send(id, "Get up now or no lunch");
    expect(JSON.stringify(res.body)).not.toMatch(/trust|assessment|forceful/);
    await send(id, "Hello");
    expect(provider.requests.at(-2)?.system).toContain("polite but unsure");
    expect(provider.requests.at(-1)?.system).toContain("do not trust this student");
  });

  it("tells Margaret when she was interrupted or spoken to very fast, for that message only", async () => {
    const id = await start();
    const voice = { wordsPerMinute: 260, interruptedMargaret: true };
    await request(app).post(`/api/session/${id}/message`).send({ clientMessageId: randomUUID(), text: "Come on", voice });
    expect(provider.requests.at(-1)?.system).toMatch(/cut you off.*very quickly/);
    await send(id, "Sorry");
    expect(provider.requests.at(-1)?.system).not.toMatch(/cut you off|very quickly/);
  });

  it("never shares memory between sessions", async () => {
    provider.queue(turn("Hello?"), turn("Hello Sam.", [{ kind: "student_name", text: "Sam" }]));
    await send(await start(), "I'm Sam");
    await send(await start(), "Hello");
    const last = provider.requests.at(-1);
    expect(last?.system).not.toContain("Sam");
    expect(JSON.stringify(last?.messages)).not.toContain("Sam");
  });

  it("answers a repeated message once, whether finished or still in progress", async () => {
    const id = await start();
    const messageId = randomUUID();
    const [a, b] = await Promise.all([send(id, "Hello", messageId), send(id, "Hello", messageId)]);
    const c = await send(id, "Hello", messageId);
    expect(a.body.reply.id).toBe(b.body.reply.id);
    expect(a.body.reply.id).toBe(c.body.reply.id);
    expect(provider.requests).toHaveLength(2);
  });

  it("rejects a different message while Margaret is answering", async () => {
    const id = await start();
    let finish = (_: object) => {};
    const called = new Promise<void>((resolve) =>
      provider.queue(() => {
        resolve();
        return new Promise((done) => (finish = done));
      }),
    );
    const first = send(id, "Hello").then((r) => r);
    await called;
    expect((await send(id, "Hurry up")).body.error.code).toBe("TURN_IN_PROGRESS");
    finish(turn("Yes dear?"));
    expect((await first).status).toBe(200);
  });

  it("does not record a failed turn, so it can be retried", async () => {
    const id = await start();
    provider.queue(new AIError("unavailable", "down"));
    const messageId = randomUUID();
    const failed = await send(id, "Hello", messageId);
    expect([failed.status, failed.body.error.code, failed.body.error.retryable]).toEqual([502, "AI_UNAVAILABLE", true]);
    expect((await send(id, "Hello", messageId)).status).toBe(200);
    expect(provider.requests.at(-1)?.messages.filter((m) => m.content === "Hello")).toHaveLength(1);
  });

  it("reports a timeout separately", async () => {
    provider.queue(new AIError("timeout", "slow"));
    const res = await request(app).post("/api/session/start");
    expect([res.status, res.body.error.code]).toEqual([504, "AI_TIMEOUT"]);
  });

  it("pauses, discards the reply in progress, resumes and ends", async () => {
    const id = await start();
    const called = new Promise<void>((resolve) =>
      provider.queue((req: { signal?: AbortSignal }) => {
        resolve();
        return new Promise((_, reject) => req.signal?.addEventListener("abort", () => reject(req.signal?.reason)));
      }),
    );
    const pending = send(id, "Hello").then((r) => r);
    await called;
    const paused = await post(id, "pause");
    expect(paused.body.message).toMatch(/trainer/);
    expect((await pending).body.error.code).toBe("SESSION_PAUSED");
    expect((await send(id, "Hello")).body.error.code).toBe("SESSION_PAUSED");
    expect((await post(id, "resume")).body.status).toBe("active");
    expect((await send(id, "Hello")).status).toBe(200);
    expect((await post(id, "end")).body.status).toBe("ended");
    expect((await send(id, "Hello")).body.error.code).toBe("SESSION_ENDED");
    expect((await post(id, "resume")).body.error.code).toBe("SESSION_ENDED");
  });

  it.each([
    ["empty text", { clientMessageId: randomUUID(), text: "   " }],
    ["long text", { clientMessageId: randomUUID(), text: "a".repeat(1001) }],
    ["missing text", { clientMessageId: randomUUID() }],
    ["bad voice details", { clientMessageId: randomUUID(), text: "Hi", voice: { wordsPerMinute: "fast" } }],
    ["bad message ID", { clientMessageId: "1", text: "Hi" }],
  ])("rejects %s", async (_name, body) => {
    const res = await request(app).post(`/api/session/${await start()}/message`).send(body);
    expect([res.status, res.body.error.code]).toEqual([400, "VALIDATION_ERROR"]);
  });

  it("rejects malformed JSON and unknown sessions", async () => {
    const id = await start();
    const bad = await request(app).post(`/api/session/${id}/message`).set("content-type", "application/json").send("{oops");
    expect(bad.status).toBe(400);
    expect((await send(randomUUID(), "Hi")).body.error.code).toBe("SESSION_NOT_FOUND");
  });

  it("limits how fast messages can be sent, but never blocks pausing or ending", async () => {
    const id = await start();
    const statuses: number[] = [];
    for (let i = 0; i < 30; i++) statuses.push((await send(id, `Message ${i}`)).status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(29);
    const blocked = await send(id, "One more");
    expect([blocked.status, blocked.body.error.code, blocked.body.error.retryable]).toEqual([429, "RATE_LIMITED", true]);
    expect((await post(id, "pause")).status).toBe(200);
    provider.queue(new AIError("unavailable", "down"));
    expect((await post(id, "end")).status).toBe(502);
  });

  it("forgets a session after an hour without use", () => {
    let now = 0;
    const store = new SessionStore(() => now);
    const { id } = store.create();
    now = 59 * 60_000;
    expect(store.get(id).id).toBe(id);
    now += 61 * 60_000;
    expect(() => store.get(id)).toThrow(/expired/);
  });

  describe("safety", () => {
    it.each(["distress", "crisis"])("replaces Margaret's reply when the student is in %s", async (level) => {
      const id = await start();
      provider.queue(turn("I still don't want a shower."));
      guard.queue(safety(level));
      const res = await send(id, "something only the classifier understands");
      expect(res.body).toMatchObject({ status: "paused", safety: { level }, reply: null });
      expect(res.body.safety.message).toMatch(/trainer/);
      expect(JSON.stringify(res.body)).not.toContain("shower");
      expect((await send(id, "Hello")).body.error.code).toBe("SESSION_PAUSED");
    });

    it("pauses on a clear phrase without needing any AI", async () => {
      const id = await start();
      provider.queue(new AIError("unavailable", "down"));
      guard.queue(new AIError("unavailable", "down"));
      const res = await send(id, "I can't handle this");
      expect(res.body).toMatchObject({ status: "paused", safety: { level: "distress" } });
      expect(guard.requests).toHaveLength(0);
    });

    it("still pauses if Margaret's reply failed", async () => {
      const id = await start();
      provider.queue(new AIError("unavailable", "down"));
      guard.queue(safety("distress"));
      expect((await send(id, "hmm")).body.status).toBe("paused");
    });

    it("does not let the conversation continue without a safety check", async () => {
      const id = await start();
      guard.queue(new AIError("unavailable", "down"));
      const res = await send(id, "Hello");
      expect([res.status, res.body.error.retryable]).toEqual([502, true]);
      expect(JSON.stringify(res.body)).not.toContain("Reply");
    });

    it("carries on after frustration", async () => {
      const id = await start();
      guard.queue(safety("frustration"));
      expect((await send(id, "This is taking ages")).body).toMatchObject({ status: "active", reply: { text: "Reply 2" } });
    });

    it("resumes after distress, and Margaret never hears about it", async () => {
      const id = await start();
      await send(id, "I feel overwhelmed");
      expect((await post(id, "resume")).body.status).toBe("active");
      await send(id, "Hello again");
      expect(JSON.stringify(provider.requests.at(-1)?.messages)).not.toContain("overwhelmed");
    });

    it("does not resume or score after a crisis", async () => {
      const id = await start();
      guard.queue(safety("crisis"));
      await send(id, "...");
      expect((await post(id, "resume")).status).toBe(409);
      const ended = await post(id, "end");
      expect(ended.body.feedback.kind).toBe("insufficient");
      expect(ended.body.feedback.message).toMatch(/emergency/);
    });
  });
});
