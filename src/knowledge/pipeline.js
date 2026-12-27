import { chunkSegments, chunkText, splitChunk } from "./chunking.js";
import { KNOWLEDGE_LIMITS } from "./config.js";
import { ImportError, throwIfAborted } from "./errors.js";
import { groundFinding } from "./grounding.js";
import { parseExtraction } from "./schema.js";

/**
 * One chunk: ask the model, validate the reply, retry malformed output, split the text if the
 * reply keeps being cut off, then check every finding against the source.
 * AI_UNAVAILABLE errors propagate so the caller can pause instead of marking sections failed.
 */
export async function extractChunk(chunk, pages, { ai, signal, limits = KNOWLEDGE_LIMITS, depth = 0 }) {
  const segments = chunkSegments(chunk, pages);
  const ocrPages = new Set(pages.filter((page) => page.method === "ocr").map((page) => page.page));
  const total = { findings: [], summaries: [], discarded: 0, invalid: 0 };
  let best = null;
  for (let attempt = 0; attempt < limits.extractionAttempts; attempt += 1) {
    throwIfAborted(signal);
    let reply;
    try { reply = await ai.extract(chunkText(chunk, pages), signal); } catch (error) {
      if (error?.code !== "AI_FAILED") throw error;
      best ||= { ok: false, complete: false, findings: [], issues: [error.message], summary: "" };
      continue;
    }
    const parsed = parseExtraction(reply.content, { maxFacts: limits.maxFactsPerChunk });
    if (reply.truncated) parsed.complete = false;
    if (!best || Number(parsed.ok) + Number(parsed.complete) > Number(best.ok) + Number(best.complete) || (!best.ok && parsed.ok)) best = parsed;
    if (parsed.ok && parsed.complete) break;
    // Asking again for the same long answer will be cut off again; split straight away.
    if (parsed.ok && !parsed.complete) break;
  }
  if (!best.ok || !best.complete) {
    const halves = depth < 2 ? splitChunk(chunk, pages) : null;
    if (halves) {
      for (const half of halves) {
        const part = await extractChunk(half, pages, { ai, signal, limits, depth: depth + 1 });
        total.findings.push(...part.findings);
        total.summaries.push(...part.summaries);
        total.discarded += part.discarded;
        total.invalid += part.invalid;
      }
      return total;
    }
    // Never present a partial answer as a complete one.
    if (!best.ok || !best.findings.length) throw new ImportError("BAD_OUTPUT", "The local model did not return usable results for this section.");
  }
  total.invalid = best.issues.length + (best.complete ? 0 : 1);
  if (best.summary && best.findings.length) total.summaries.push(best.summary);
  for (const finding of best.findings) {
    const grounded = groundFinding(finding, segments, { ocrPages });
    if (grounded) total.findings.push(grounded); else total.discarded += 1;
  }
  return total;
}
