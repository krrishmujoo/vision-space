import { CATEGORY_IDS, CONFIDENCE_LEVELS, TEMPORAL_IDS } from "./categories.js";
import { cleanText, truncate } from "./text.js";

// Sent to Ollama as a structured-output format. Kept flat because small models handle
// shallow objects far more reliably than nested ones. Order matters: the model writes fields in
// this order, and quoting first makes it walk through the text instead of the category list.
export const EXTRACTION_FORMAT = {
  type: "object",
  properties: {
    facts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          quote: { type: "string" },
          content: { type: "string" },
          title: { type: "string" },
          category: { type: "string", enum: CATEGORY_IDS },
          time: { type: "string", enum: TEMPORAL_IDS },
          basis: { type: "string", enum: ["stated", "interpreted"] },
          date: { type: "string" },
          confidence: { type: "string", enum: CONFIDENCE_LEVELS }
        },
        required: ["quote", "content", "title", "category", "time", "basis", "date", "confidence"]
      }
    },
    summary: { type: "string" }
  },
  required: ["facts", "summary"]
};

export const FACT_LIMITS = { title: 120, content: 700, quote: 600, date: 40, summary: 400 };

// Reads complete `{…}` objects out of an array that was cut off part-way through.
function salvageObjects(text) {
  const start = text.search(/"facts"\s*:\s*\[/);
  if (start < 0) return [];
  const objects = [];
  let depth = 0;
  let begin = -1;
  let inString = false;
  for (let index = text.indexOf("[", start) + 1; index < text.length; index += 1) {
    const character = text[index];
    if (inString) {
      if (character === "\\") index += 1;
      else if (character === '"') inString = false;
    } else if (character === '"') inString = true;
    else if (character === "{") { if (depth === 0) begin = index; depth += 1; }
    else if (character === "}") {
      depth -= 1;
      if (depth === 0) { try { objects.push(JSON.parse(text.slice(begin, index + 1))); } catch { /* skip a broken object */ } }
    } else if (character === "]" && depth === 0) break;
  }
  return objects;
}

export function stripReasoning(value) {
  return String(value ?? "").replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/^[\s\S]*<\/think>/i, "").trim();
}

function validateFinding(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { error: "A finding was not an object." };
  const category = cleanText(raw.category).toLowerCase();
  if (!CATEGORY_IDS.includes(category)) return { error: `Unknown category "${truncate(category, 30)}".` };
  for (const field of ["title", "content", "quote"]) {
    if (typeof raw[field] !== "string" || !cleanText(raw[field])) return { error: `A finding had no ${field}.` };
  }
  const time = cleanText(raw.time).toLowerCase();
  const confidence = cleanText(raw.confidence).toLowerCase();
  const date = typeof raw.date === "string" ? cleanText(raw.date) : "";
  return {
    value: {
      category,
      title: truncate(cleanText(raw.title), FACT_LIMITS.title),
      content: truncate(cleanText(raw.content), FACT_LIMITS.content),
      quote: String(raw.quote).slice(0, FACT_LIMITS.quote),
      temporal: TEMPORAL_IDS.includes(time) ? time : "uncertain",
      basis: raw.basis === "stated" ? "stated" : "interpreted",
      date: /^(?:none|null|n\/?a|unknown|not (?:stated|given|specified|mentioned))?$/i.test(date) ? "" : truncate(date, FACT_LIMITS.date),
      confidence: CONFIDENCE_LEVELS.includes(confidence) ? confidence : "low"
    }
  };
}

/**
 * Turns raw model text into validated findings.
 * `ok` is false when the reply was not the JSON we asked for; `complete` is false when the
 * reply was cut off, in which case any whole findings before the cut are still returned.
 */
export function parseExtraction(raw, { maxFacts = 24 } = {}) {
  const text = stripReasoning(raw).replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let data = null;
  let complete = true;
  try { data = JSON.parse(text); } catch {
    const from = text.indexOf("{");
    const to = text.lastIndexOf("}");
    if (from >= 0 && to > from) { try { data = JSON.parse(text.slice(from, to + 1)); } catch { /* handled below */ } }
  }
  if (!data || typeof data !== "object" || !Array.isArray(data.facts)) {
    const salvaged = salvageObjects(text);
    if (!salvaged.length) return { ok: false, complete: false, summary: "", findings: [], issues: ["The model did not return the expected structure."] };
    data = { facts: salvaged };
    complete = false;
  }
  const findings = [];
  const issues = [];
  for (const item of data.facts.slice(0, maxFacts)) {
    const result = validateFinding(item);
    if (result.value) findings.push(result.value); else issues.push(result.error);
  }
  // A reply where every finding is invalid is malformed output, not "nothing found".
  const ok = findings.length > 0 || data.facts.length === 0;
  return { ok, complete, summary: truncate(cleanText(data.summary), FACT_LIMITS.summary), findings, issues };
}
