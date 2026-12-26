import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { httpApi } from "./services/httpApi";
import { createBrowserSpeechToText } from "./services/voice/browserSpeechToText";
import { createBrowserTextToSpeech } from "./services/voice/browserTextToSpeech";
import "./index.css";

const voice = { stt: createBrowserSpeechToText(), tts: createBrowserTextToSpeech() };

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
createRoot(root).render(
  <StrictMode>
    <App api={httpApi} voice={voice} />
  </StrictMode>,
);
