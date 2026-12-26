# Margaret: design note

A care student talks aloud with Margaret, a fictional 82-year-old with mild memory loss who does not want her shower today. The goal is to practise listening and respecting her choice, **not** to persuade her.

## Design choices

- **Her trust is earned.** Each message is judged for how it was said. Trust rises slowly, falls quickly, and decides how open she is. One apology does not undo a threat.
- **She remembers.** She recalls names and promises from the conversation, and keeps what a student *claims* apart from what is known.
- **Safety stands apart from the character.** A separate check runs on every message before Margaret's reply is used. It tells "you seem upset" from "I'm upset". If the student is distressed, a fixed message, not an AI-written one, directs them to a trainer. An "I need a break" button is always visible.
- **Feedback needs evidence.** The AI rates 12 fixed points and code calculates the scores. Every quote is checked against the student's real words. Accepting Margaret's "no" can earn full marks.
- **Fair to language learners.** Accent, grammar and pauses are never judged.

## Technical architecture

A React web app uses the browser's own speech recognition and voice. An Express server in TypeScript holds the session in memory and calls the AI: Google Gemini 3.5 Flash-Lite for Margaret and feedback, and Groq (gpt-oss-120b) for the safety check. Each backs up the other. Nothing is saved to disk.

## Limitations

- **Distress detection can be wrong.** It is not a clinical tool and does not replace a trainer nearby. My test sets were small.
- **Scores are a conversation starter, not an assessment.** They vary between runs, most for mixed performances, and no care trainer has checked them yet.
- **Voice depends on the browser.** Voice input needs Chrome or Edge, and Margaret's voice depends on the computer. Tone of voice is not analysed, only words, pace and interruptions.
- **Replies usually take 2 to 4 seconds**, sometimes 10 or more when the free services are busy.
- **Free services have limits.** Google may use free-tier text to improve its products, so no real details should be shared.

## Cost per session

| A session of 12 student messages | Cost |
|---|---|
| As built, on free tiers with browser voice | **$0** |
| Same session at Gemini's list price | **about $0.025**, or $25 for 1,000 sessions |

Measured: about 27,600 input and 6,700 output tokens, at $0.30 and $2.50 per million (Google's price page, 26 December 2026). Hosting and a premium voice would be extra.

## Next steps

1. Have care trainers review the feedback and distress checks against real teaching standards.
2. Try it with a small group of students, including those learning English.
3. Add a natural older voice, and move to a paid plan so text is not used to improve products.
4. Add more residents and situations, and a trainer view that students agree to share.
