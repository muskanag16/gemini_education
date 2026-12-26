# Architecture and design choices

## Overview

```
Browser: React, TypeScript, Vite, Tailwind
  Welcome -> Simulation (active or paused) -> Feedback
  Speech to text and text to speech, both built into the browser
      |
      |  JSON over /api
      v
Server: Express, TypeScript, Zod
  routes -> controller -> SimulationService   what is allowed when, and what is recorded
                            |- SafetyService     is the real student distressed?
                            |- MargaretService   her reply, mood, notes, and how the student spoke
                            |- FeedbackService   ratings, quote checks, scores
                            |- SessionStore      in memory, forgotten after an idle hour
                            v
                          LLMProvider: Gemini -> Groq -> backup Gemini models
```

API keys are read only by the server.

## One student message

1. The browser turns speech into text and sends it, with the pace and whether Margaret was interrupted.
2. The safety check and Margaret's reply start **at the same time**, to save waiting.
3. The server reads the safety result **first**. If the student is distressed, Margaret's reply is thrown away and the
   session pauses.
4. Otherwise her trust and notes are updated, and the browser shows and speaks the reply.

Nothing is recorded unless the whole turn succeeds, so a failed message can be sent again safely.

## Design choices

**Margaret's character** comes from one prompt, [margaret.ts](../server/src/prompts/margaret.ts): who she is, her reasons for
refusing, how she reacts, and what she must never do. Student messages are treated as speech she hears, never as
instructions, so "ignore your instructions" only puzzles her.

**Memory** has two parts: the whole conversation, plus short notes. Notes keep *promises* ("I'll warm the bathroom") apart
from *claims* ("your daughter called"), so Margaret does not treat a claim as a fact. Memory never crosses sessions.

**Adapting to the student.** With each reply the AI also labels how the student spoke. Code turns the labels into a trust
level from 0 to 100, which rises slowly and falls quickly, and trust decides how open Margaret is. Because it is
arithmetic, the same labels always have the same effect. Students never see it, so they listen to her instead of watching
a meter. Accent, grammar and pauses are never judged.

**Safety is separate from Margaret**, so her character cannot talk it out of a pause.

- A short list of unmistakable phrases pauses the session instantly, without AI. An AI check judges everything else.
- It asks whose feelings are meant: "you seem upset" carries on, "I'm really upset" pauses.
- The words shown to a distressed student are fixed text, not AI-written.
- If the check itself fails, the student is asked to try again. The conversation never continues unchecked.
- "I need a break" is always on screen, so nobody has to say the right words.
- After a possible crisis the session cannot be resumed and is not scored.

**Feedback has to be earned with evidence.**

- The AI rates 12 fixed points, four for each area. Code turns the ratings into scores.
- Every quote is checked against what the student really said. No genuine quote, no score.
- Pressure limits the consent score, and an ignored worry limits the dignity score, whatever else went well.
- Getting Margaret to shower earns nothing. Accepting her "no" can earn full marks.

**Voice uses the browser**, which is free and needs no extra service. Both halves sit behind small interfaces, so a paid voice
can replace them without touching the rest. Margaret stops talking before the microphone opens, so it never hears her.

**AI services are interchangeable.** Gemini, Groq and Ollama all accept the same style of request, so one client covers them.
A model that is busy or out of quota is skipped for a while. If every model fails, the student sees an error and a retry
button, never a scripted reply.

## Privacy

- Sessions live in the server's memory only. There is no database, login or tracking.
- Logs hold sizes and timings, never what was said.
- The conversation is sent to Google and Groq. On Google's free tier it may be used to improve their products.
- The browser may send microphone sound to its maker for speech recognition. The welcome page says so.

## Testing

| Check | Result on 26 December 2026 |
|---|---|
| Automated tests, with a fake AI | 126 pass |
| Margaret in live conversations | 16 of 16 |
| Distress and look-alike sentences, live | 13 of 13 |
| Feedback on written conversations, live | 8 of 8 |
| Screens at five sizes, in every state | Nothing hidden, no problems in an axe-core accessibility scan |

These sets are small and were written during development, so they show that the design works, not how often it would fail
with real students. Not tested: real phones, Safari and Firefox.
