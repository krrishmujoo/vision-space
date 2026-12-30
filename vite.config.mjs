import { defineConfig, loadEnv } from "vite";
import { INSTANCE } from "./instance.config.js";
import { resolveBridgeUrl } from "./src/lib/bridgeConfig.js";

export default defineConfig(({ mode }) => {
  // Stop here on a bad address rather than in the browser.
  resolveBridgeUrl(loadEnv(mode, process.cwd(), "VITE_").VITE_AI_BRIDGE_URL);
  return {
    // Moving to a free port would open a different, possibly shared, set of browser data.
    server: { port: INSTANCE.appPort, strictPort: true },
    preview: { port: INSTANCE.previewPort, strictPort: true }
  };
});
