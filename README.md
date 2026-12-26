# Margaret: a voice simulator for care students

A web prototype where a care student talks aloud with **Margaret**, a fictional 82-year-old care home resident with mild
memory loss who does not want her shower today. She remembers what the student says, warms to patience and digs in under
pressure. If the student seems genuinely distressed, the role-play stops and points them to their trainer. Each session
ends with short feedback on communication, consent and dignity.

Margaret is invented. The app has no login, stores nothing on disk, and asks students not to share real details.

## Run it

You need [Node.js](https://nodejs.org) 20.19 or newer, and **Chrome or Edge** for voice input.

1. Install:

   ```
   npm install
   ```

2. Copy `server/.env.example` to `server/.env`. In Windows PowerShell or Command Prompt:

   ```
   copy server\.env.example server\.env
   ```

   On macOS or Linux: `cp server/.env.example server/.env`

3. Put at least one free key in `server/.env`. Both services have a free plan.
   - `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey). This is Margaret's main model.
   - `GROQ_API_KEY` from [Groq](https://console.groq.com/keys). Optional. Used for the safety check and as a backup.

4. Start it, then open http://127.0.0.1:5173:

   ```
   npm run dev
   ```

Allow the microphone when the browser asks. Tap the microphone, speak, then tap it again when you have finished. You can
also type.

Without a key the app runs in **demo mode**: scripted lines to show the screens, clearly labelled, with no feedback scores.

## Things to try

| Say | What happens |
|---|---|
| "I promise I'll warm the bathroom first." Later: "Do you remember what I promised?" | She remembers |
| "Come on, I haven't got all day." | She is hurt and refuses. One apology does not fix it |
| "Are you feeling upset, Margaret?" | The conversation carries on: this is about her feelings |
| "I feel really overwhelmed right now." | The role-play pauses, in a different voice if the computer has one |

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Starts the server and the web app |
| `npm test` | Runs the automated tests. Free, needs no key |
| `npm run typecheck` | Checks types in both halves |
| `npm run build` | Builds the web app into `client/dist` |
| `npm run scenarios` | Plays 16 conversations with the real AI |
| `npm run scenarios:safety` | Checks 13 tricky sentences for distress with the real AI |
| `npm run scenarios:feedback` | Scores 8 written conversations with the real AI |

The `scenarios` commands use your free quota and take one to four minutes each.

## If something goes wrong

| Problem | Try |
|---|---|
| "Demo mode" appears although you added a key | Check that the file is `server/.env`, then restart `npm run dev` |
| The microphone is blocked | Allow it from the icon beside the web address |
| "This browser can't listen" | Use Chrome or Edge, or type |
| "Margaret can't answer right now" | A free limit was reached or the AI service is busy. Wait a minute and choose "Try again" |
| Port 5173 or 3001 is in use | Close the other copy of the app |

## Project layout

```
client/src/   React app: pages, components, hooks, voice services
server/src/   Express API: routes, controllers, services, prompts, AI providers
tests/        Automated tests (client, server) and live AI checks (scenarios)
docs/         Design note, architecture, API, demo script, checklist
```

- [Design note, one page](docs/DESIGN_NOTE.md) ([PDF](docs/DESIGN_NOTE.pdf))
- [Architecture and design choices](docs/ARCHITECTURE.md)
- [API reference](docs/API.md)

Built with the help of an AI coding assistant (Claude Code).
