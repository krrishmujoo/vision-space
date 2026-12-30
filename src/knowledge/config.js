import { resolveBridgeUrl } from "../lib/bridgeConfig.js";

// Every limit the importer obeys lives here. Limits a deployer is likely to tune can be
// overridden with VITE_KNOWLEDGE_* variables (see .env.example); none of them are secrets.
const env = import.meta.env || {};

function positiveNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const KNOWLEDGE_LIMITS = Object.freeze({
  maxFileBytes: positiveNumber(env.VITE_KNOWLEDGE_MAX_FILE_MB, 50) * 1024 * 1024,
  maxPages: Math.floor(positiveNumber(env.VITE_KNOWLEDGE_MAX_PAGES, 300)),
  // Pages with fewer visible characters than this are treated as having no usable text layer.
  minPageCharacters: 24,
  // Small models skim long sections: with Qwen3 1.7B, shorter ones surface noticeably more facts.
  chunkCharacters: Math.floor(positiveNumber(env.VITE_KNOWLEDGE_CHUNK_CHARACTERS, 1500)),
  chunkOverlap: 200,
  minChunkCharactersToSplit: 600,
  extractionAttempts: 2,
  maxFactsPerChunk: 24,
  ocrMaxPixels: 6_000_000,
  ocrScale: 2.2,
  ocrMinConfidence: 45
});

export const OCR_LANGUAGE = env.VITE_KNOWLEDGE_OCR_LANGUAGE || "eng";

// Copied out of node_modules by scripts/sync-vendor.mjs so nothing is fetched from a CDN.
export const VENDOR_BASE = `${env.BASE_URL || "/"}vendor/`;
export const AI_BRIDGE = resolveBridgeUrl(env.VITE_AI_BRIDGE_URL);
