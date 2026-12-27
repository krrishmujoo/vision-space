import { containment, jaccard, normalize, numbersIn, sameSet, tokenize } from "./text.js";

// Attributes a person normally has one of. Two different values are worth questioning.
const SINGULAR = /^(?:current |present |my |full )*(?:name|role|job|job title|position|title|employer|company|location|city|home|hometown|birthplace|nationality|age|date of birth|birthday|degree|university|college|school|major|gpa|grade|graduation(?: date| year)?|expected graduation|marital status|focus|priority)$/;
const NEGATION = /\b(?:not|never|no longer|without|stopped|left|quit)\b|n't\b/i;

export function fingerprint(item) {
  return {
    category: item.category,
    temporal: item.temporal,
    title: normalize(item.title),
    content: normalize(item.content),
    titleTokens: new Set(tokenize(item.title)),
    contentTokens: new Set(tokenize(item.content)),
    numbers: numbersIn(`${item.content} ${item.date || ""}`),
    negated: NEGATION.test(item.content)
  };
}

/** "duplicate", "conflict" or null. Conservative: a warning for the user, never an automatic edit. */
export function relate(left, right) {
  const a = left.titleTokens ? left : fingerprint(left);
  const b = right.titleTokens ? right : fingerprint(right);
  const overlap = jaccard(a.contentTokens, b.contentTokens);
  const smaller = a.contentTokens.size <= b.contentTokens.size ? a : b;
  const larger = smaller === a ? b : a;
  const contained = smaller.contentTokens.size >= 4 && containment(smaller.contentTokens, larger.contentTokens) >= 0.9;
  const similar = overlap >= 0.55 || contained;
  const numbersClash = a.numbers.size > 0 && b.numbers.size > 0
    && containment(a.numbers, b.numbers) < 1 && containment(b.numbers, a.numbers) < 1;
  const doneVersusPlanned = (a.temporal === "aspiration") !== (b.temporal === "aspiration");
  const pastVersusPresent = (a.temporal === "current" && b.temporal === "historical") || (a.temporal === "historical" && b.temporal === "current");

  if (a.content === b.content) return doneVersusPlanned || pastVersusPresent ? "conflict" : "duplicate";
  if (similar) {
    if (numbersClash || a.negated !== b.negated || doneVersusPlanned || pastVersusPresent) return "conflict";
    if (overlap >= 0.75 || contained) return "duplicate";
  }
  if (a.category === b.category) {
    if (a.title === b.title && SINGULAR.test(a.title) && a.temporal === b.temporal && overlap < 0.75) return "conflict";
    if (sameSet(a.titleTokens, b.titleTokens) && a.titleTokens.size >= 2 && numbersClash && overlap >= 0.3) return "conflict";
  }
  return null;
}

/** Looks `item` up against many others in one pass, reusing pre-computed fingerprints. */
export function findRelations(item, candidates) {
  const own = item.titleTokens ? item : fingerprint(item);
  const duplicates = [];
  const conflicts = [];
  for (const candidate of candidates) {
    const relation = relate(own, candidate.print);
    if (relation === "duplicate") duplicates.push(candidate.item);
    else if (relation === "conflict") conflicts.push(candidate.item);
  }
  return { duplicates, conflicts };
}

export const indexForComparison = (items) => items.map((item) => ({ item, print: fingerprint(item) }));

const RANK = { low: 0, medium: 1, high: 2 };

function addSources(target, sources) {
  const known = new Set(target.map((source) => `${source.pageStart}:${normalize(source.excerpt)}`));
  const merged = [...target];
  for (const source of sources) {
    const key = `${source.pageStart}:${normalize(source.excerpt)}`;
    if (!known.has(key)) { known.add(key); merged.push(source); }
  }
  return merged;
}

/**
 * Folds findings from one chunk into what the document has already produced. Repeats become
 * extra evidence; repeats of something the user already decided on are dropped, so a retry
 * never resurrects a rejected fact.
 */
export function mergeFindings(existing, incoming, createFact) {
  const facts = existing.map((fact) => ({ ...fact }));
  const prints = facts.map(fingerprint);
  const changed = new Set();
  let merged = 0;
  for (const finding of incoming) {
    const print = fingerprint(finding);
    const at = prints.findIndex((candidate) => relate(candidate, print) === "duplicate");
    if (at < 0) {
      const fact = createFact({ ...finding, position: facts.length });
      facts.push(fact);
      prints.push(print);
      changed.add(facts.length - 1);
      continue;
    }
    merged += 1;
    const fact = facts[at];
    if (fact.status !== "pending" || fact.edited) continue;
    const preferNew = finding.content.length > fact.content.length && RANK[finding.confidence] >= RANK[fact.confidence];
    facts[at] = {
      ...fact,
      ...(preferNew ? { title: finding.title, content: finding.content, basis: finding.basis, confidence: finding.confidence } : {}),
      date: fact.date || finding.date,
      flags: [...new Set([...fact.flags, ...finding.flags])],
      sensitive: [...fact.sensitive, ...finding.sensitive.filter((entry) => !fact.sensitive.some((known) => known.id === entry.id))],
      sources: addSources(fact.sources, finding.sources)
    };
    prints[at] = fingerprint(facts[at]);
    changed.add(at);
  }
  return { facts, changed: [...changed].map((index) => facts[index]), merged };
}
