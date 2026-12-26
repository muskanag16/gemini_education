import { useSimulation } from "./hooks/useSimulation";
import { FeedbackPage } from "./pages/FeedbackPage";
import { SimulationPage } from "./pages/SimulationPage";
import { WelcomePage } from "./pages/WelcomePage";
import type { SimulationApi } from "./services/api";
import type { VoiceServices } from "./services/voice/types";

export function App({ api, voice }: { api: SimulationApi; voice: VoiceServices }) {
  const simulation = useSimulation(api);
  const { state, start, reset } = simulation;

  if (state.screen === "feedback" && state.feedback) {
    return <FeedbackPage feedback={state.feedback} mode={state.mode} onRestart={reset} />;
  }
  if (state.screen === "simulation") {
    return <SimulationPage key={state.sessionId} simulation={simulation} voice={voice} />;
  }
  return <WelcomePage starting={state.busy === "starting"} error={state.error} onStart={start} />;
}
