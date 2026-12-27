import { looksLikeInjection, detectSensitive } from "./sensitive.js";
import { cleanText, containment, normalize, normalizeWithMap, numbersIn, tokenize, truncate } from "./text.js";

const ASPIRATION = /\b(?:hop(?:e|es|ing) to|plan(?:s|ning)? to|want(?:s)? to|would like to|aim(?:s|ing)? to|aspir(?:e|es|ing) to|dream(?:s|ing)? of|intend(?:s|ing)? to|goal is|ambition is|my goals?|working towards?|looking to|one day|someday|by 20\d\d,? i (?:will|want))\b/i;

function passageAt(joined, start, end) {
  // Very short quotes such as "Python" are widened to the line they sit on.
  let from = start;
  let to = end;
  if (end - start < 28) {
    from = joined.lastIndexOf("\n", start - 1) + 1;
    const lineEnd = joined.indexOf("\n", end);
    to = lineEnd < 0 ? joined.length : lineEnd;
    if (to - from > 320) { from = Math.max(from, start - 120); to = Math.min(to, end + 120); }
  }
  return { from, to };
}

/** Finds the model's quote in the real text. Returns null when the document does not support it. */
export function locateQuote(quote, segments) {
  let joined = "";
  const spans = [];
  for (const segment of segments) {
    const start = joined.length;
    joined += segment.text;
    spans.push({ page: segment.page, start, end: joined.length });
    joined += "\n";
  }
  const pageAt = (offset) => (spans.find((span) => offset < span.end + 1) || spans[spans.length - 1]).page;
  const result = (start, end, exact) => {
    const { from, to } = passageAt(joined, start, end);
    return { pageStart: pageAt(start), pageEnd: pageAt(Math.max(start, end - 1)), excerpt: truncate(cleanText(joined.slice(from, to)), 600), exact };
  };

  const needle = normalize(quote.replace(/\[Page \d+\]/gi, " "));
  if (!needle) return null;
  const haystack = normalizeWithMap(joined);
  const at = ` ${haystack.text} `.indexOf(` ${needle} `);
  if (at >= 0) {
    const last = haystack.map[at + needle.length - 1];
    let end = last + String.fromCodePoint(joined.codePointAt(last)).length;
    if (/[.!?)]/.test(joined[end] || "")) end += 1;
    return result(haystack.map[at], end, true);
  }

  // Small models often paraphrase slightly. Accept the closest passage only if nearly all of
  // the quote's meaningful words, and all of its numbers, are really there.
  const wanted = new Set(tokenize(quote));
  if (wanted.size < 3) return null;
  const sentences = [...joined.matchAll(/[^\n.!?]+[.!?]*/g)].filter((match) => match[0].trim());
  let best = null;
  for (let index = 0; index < sentences.length; index += 1) {
    for (let span = 1; span <= 3 && index + span <= sentences.length; span += 1) {
      const start = sentences[index].index;
      const tail = sentences[index + span - 1];
      const end = tail.index + tail[0].length;
      const score = containment(wanted, new Set(tokenize(joined.slice(start, end)))) - (span - 1) * 0.04;
      if (!best || score > best.score) best = { score, start, end };
    }
  }
  if (!best || best.score < 0.75) return null;
  if (containment(numbersIn(quote), numbersIn(joined.slice(best.start, best.end))) < 1 && numbersIn(quote).size) return null;
  return result(best.start, best.end, false);
}

const ONGOING = /\b(?:present|now|current(?:ly)?|today|ongoing|since)\b/i;
const FORWARD_LOOKING = new Set(["goals", "vision", "priorities"]);
const DATED_PAST = new Set(["education", "career", "achievements", "experiences"]);

// True when the passage itself dates the fact to a year that has already ended.
function endedBefore(text, year) {
  if (ONGOING.test(text)) return false;
  const years = (text.match(/\b(?:19|20)\d\d\b/g) || []).map(Number);
  return years.length > 0 && Math.max(...years) < year;
}

const lower = (level) => (level === "high" ? "medium" : "low");

/**
 * Checks a validated finding against the source text. Anything the document does not support
 * is dropped (null) or visibly downgraded, whatever confidence the model claimed.
 */
export function groundFinding(finding, segments, { ocrPages = new Set(), year = new Date().getFullYear() } = {}) {
  const located = locateQuote(finding.quote, segments);
  if (!located) return null;
  const source = segments.map((segment) => segment.text).join("\n");
  const flags = [];
  let { confidence, basis, temporal, category, date } = finding;

  if (!located.exact) { flags.push("approximate-quote"); confidence = lower(confidence); }

  const sourceNumbers = numbersIn(source);
  if (date) {
    const digits = numbersIn(date);
    const supported = digits.size ? containment(digits, sourceNumbers) === 1 : normalize(source).includes(normalize(date));
    if (!supported) date = "";
  }
  const claim = `${finding.title} ${finding.content}`;
  const claimNumbers = numbersIn(claim);
  const inventedNumber = claimNumbers.size > 0 && containment(claimNumbers, sourceNumbers) < 1;
  if (inventedNumber || containment(new Set(tokenize(finding.content)), new Set(tokenize(source))) < 0.5) {
    flags.push("unsupported-detail");
    confidence = "low";
    basis = "interpreted";
  }

  // The wording of the source decides between plans and results, not the model's label.
  const hoped = ASPIRATION.test(located.excerpt);
  const past = endedBefore(`${located.excerpt} ${date}`, year);
  if (hoped && category === "achievements") {
    category = "goals";
    temporal = "aspiration";
    flags.push("reclassified");
  } else if (hoped && temporal !== "aspiration" && ASPIRATION.test(finding.quote)) {
    temporal = "aspiration";
    flags.push("time-adjusted");
  } else if (!hoped && temporal === "aspiration" && !FORWARD_LOOKING.has(category)) {
    temporal = past ? "historical" : "uncertain";
    flags.push("time-adjusted");
  } else if (!hoped && past && temporal === "current" && DATED_PAST.has(category)) {
    temporal = "historical";
    flags.push("time-adjusted");
  }

  for (let page = located.pageStart; page <= located.pageEnd; page += 1) {
    if (ocrPages.has(page)) { flags.push("ocr"); confidence = lower(confidence); break; }
  }
  if (looksLikeInjection(`${located.excerpt} ${claim}`)) { flags.push("instruction-like"); confidence = "low"; }
  const sensitive = detectSensitive(finding.title, finding.content, located.excerpt);

  return {
    category,
    title: finding.title,
    content: finding.content,
    date,
    temporal,
    basis,
    confidence,
    flags: [...new Set(flags)],
    sensitive,
    sources: [{ pageStart: located.pageStart, pageEnd: located.pageEnd, excerpt: located.excerpt }]
  };
}
