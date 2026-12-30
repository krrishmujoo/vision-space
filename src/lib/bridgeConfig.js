// Shared by the browser app, Vite and the AI bridge, so it must not import anything browser- or
// Node-specific.
import { INSTANCE } from "../../instance.config.js";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

function parse(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch { return null; }
}

/** The bridge address the app calls. Document text is sent there, so it must be this computer. */
export function resolveBridgeUrl(value) {
  const given = String(value || "").trim();
  if (!given) return `http://127.0.0.1:${INSTANCE.bridgePort}`;
  const url = parse(given);
  if (!url || !LOOPBACK.has(url.hostname)) throw new Error(`VITE_AI_BRIDGE_URL must be an address on this computer, such as http://127.0.0.1:${INSTANCE.bridgePort}. Received: ${given}`);
  return url.origin;
}

/** Exact origins allowed to call the bridge, from a comma-separated list. Wildcards are refused. */
export function resolveAllowedOrigins(value) {
  const given = String(value || "").split(",").map((item) => item.trim()).filter(Boolean);
  if (!given.length) return new Set([`http://localhost:${INSTANCE.appPort}`, `http://127.0.0.1:${INSTANCE.appPort}`]);
  return new Set(given.map((item) => {
    const url = parse(item);
    if (!url || item.includes("*") || url.origin !== item.replace(/\/$/, "").toLowerCase()) throw new Error(`VISION_AI_ORIGINS must list exact origins, such as http://localhost:${INSTANCE.appPort}. Received: ${item}`);
    return url.origin;
  }));
}
