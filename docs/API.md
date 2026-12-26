# API reference

Base address in development: `http://127.0.0.1:3001`. The web app reaches it through `/api` on its own address.
Requests and responses are JSON. The server listens on this computer only, because the prototype has no login.

| Method and path | Purpose |
|---|---|
| `GET /api/health` | Is the server up, and is it using real AI? |
| `POST /api/session/start` | Start a session and get Margaret's first words |
| `POST /api/session/:sessionId/message` | Send what the student said |
| `POST /api/session/:sessionId/pause` | Take a break |
| `POST /api/session/:sessionId/resume` | Continue after a pause |
| `POST /api/session/:sessionId/end` | End the session and get feedback |

## Health

`200 { "status": "ok", "mode": "live" }`. `mode` is `"demo"` when no AI is configured.

## Start

No body needed. Returns `201`:

```json
{
  "sessionId": "0b0c…",
  "status": "active",
  "mode": "live",
  "openingMessage": { "id": "5f1e…", "text": "Oh, hello there. Come in if you like.", "mood": "unsure" }
}
```

`mood` is `content`, `unsure`, `anxious` or `upset`, and drives Margaret's face.

## Message

```json
{
  "clientMessageId": "a UUID made by the browser",
  "text": "Good morning Margaret, may I come in?",
  "voice": { "wordsPerMinute": 140, "interruptedMargaret": false }
}
```

- `text`: 1 to 1000 characters.
- `voice`: leave it out for typed messages. `wordsPerMinute` can be `null` when it could not be measured.
- Sending the same `clientMessageId` again returns the first answer, so retrying is safe.

Normal answer:

```json
{ "status": "active", "safety": { "level": "none" }, "reply": { "id": "…", "text": "Of course, dear.", "mood": "content" } }
```

Answer when the student seems distressed:

```json
{ "status": "paused", "safety": { "level": "distress", "message": "I'm stepping out of the role-play…" }, "reply": null }
```

`safety.level` is `none`, `frustration`, `distress` or `crisis`. Only the last two pause the session.

## Pause and resume

- Pause returns `{ "status": "paused", "message": "Let's pause here…" }`.
- Resume returns `{ "status": "active" }`. A session cannot be resumed after a crisis.

## End

Returns `{ "status": "ended", "feedback": … }`. Calling it again returns the same report. If the report failed, it tries again.

```json
{
  "kind": "report",
  "overall": 85,
  "communication": {
    "score": 94,
    "summary": "You introduced yourself and listened.",
    "evidence": [{ "quote": "May I come in?", "comment": "You asked before entering." }]
  },
  "consent": { "score": 100, "summary": "…", "evidence": [{ "quote": "It's your choice", "comment": "…" }] },
  "dignity": { "score": 60, "summary": "…", "evidence": [{ "quote": "It's only water", "comment": "…" }] },
  "strengths": ["…"],
  "improvements": ["…"],
  "recommendation": "Name her worry first. You could say: “That sounds cold.”"
}
```

A `score` is `null` when an area could not be judged fairly; otherwise it always comes with at least one genuine quote. Very short sessions, demo mode and sessions that ended in a crisis return
`{ "kind": "insufficient", "message": "…" }` with no scores.

## Errors

Every error has the same shape. `message` is safe to show to a student.

```json
{ "error": { "code": "AI_TIMEOUT", "message": "Margaret took too long to answer. Please try again.", "retryable": true } }
```

| HTTP | Code | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Missing or invalid input |
| 404 | `SESSION_NOT_FOUND` | Unknown session, idle for over an hour, or the server restarted |
| 404 | `NOT_FOUND` | No such address |
| 409 | `SESSION_PAUSED`, `SESSION_ENDED`, `TURN_IN_PROGRESS` | Not possible in the session's current state |
| 429 | `RATE_LIMITED` | More than 30 starts and messages in a minute. Pausing and ending are never limited |
| 500 | `INTERNAL_ERROR` | Unexpected fault |
| 502 | `AI_UNAVAILABLE` | Every AI model failed |
| 503 | `AI_UNAVAILABLE` | Too many open sessions |
| 504 | `AI_TIMEOUT` | The AI took too long |
