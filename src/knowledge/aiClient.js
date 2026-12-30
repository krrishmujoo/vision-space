import { AI_BRIDGE } from "./config.js";
import { ImportError, throwIfAborted } from "./errors.js";

export const AI_UNAVAILABLE = "AI_UNAVAILABLE";

async function call(path, options, signal) {
  let response;
  let data;
  try {
    response = await fetch(AI_BRIDGE + path, { ...options, signal });
    data = await response.json();
  } catch {
    throwIfAborted(signal);
    throw new ImportError(AI_UNAVAILABLE, "The local AI bridge is not running. Start it with npm run ai:server, then retry.");
  }
  if (response.ok) return data;
  if (response.status === 409) throw new ImportError(AI_UNAVAILABLE, data.error || "The local model is not installed.");
  if (response.status === 503) throw new ImportError(AI_UNAVAILABLE, data.error || "Ollama is not running. Open it, then retry.");
  throw new ImportError("AI_FAILED", data.error || "The local model could not process this section.");
}

export const localAi = {
  async check(signal) {
    const status = await call("/api/health", {}, signal);
    if (!status.available) throw new ImportError(AI_UNAVAILABLE, "Ollama is not running. Open it, then retry.");
    if (!status.modelInstalled) throw new ImportError(AI_UNAVAILABLE, `The model ${status.model} is not installed. Run: ollama pull ${status.model}`);
    return status.model;
  },
  extract: (text, signal) => call("/api/extract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }, signal)
};
