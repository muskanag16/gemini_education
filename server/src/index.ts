import { createProvider } from "./ai/createProvider.ts";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";

const config = loadConfig();

// Local only: the prototype has no login, so it is not exposed to the network.
createApp(createProvider(config, config.AI_PROVIDERS), createProvider(config, config.SAFETY_PROVIDERS)).listen(config.PORT, "127.0.0.1", (error) => {
  if (error) throw error;
  console.log(`Margaret server listening on http://127.0.0.1:${config.PORT}`);
});
