// Text utilities shared by grounding, deduplication and retrieval. No DOM or storage access.

const STOPWORDS = new Set(("a an and are as at be been being but by can could did do does for from had has have he her hers him his how i if in into is it its me my mine of on or our ours she should so some than that the their theirs them then there these they this those to too us was we were what when where which who whom why will with would you your yours about also just very more most any all tell know please").split(" "));

export function cleanText(value) {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function truncate(value, limit) {
  const text = String(value ?? "");
  return text.length <= limit ? text : text.slice(0, Math.max(0, limit - 1)).trimEnd() + "…";
}

// Lower-cases and collapses punctuation while remembering where each character came from,
// so a match in normalised text can be mapped back to the exact original passage.
export function normalizeWithMap(value) {
  const source = String(value ?? "");
  let text = "";
  const map = [];
  let pendingSpace = false;
  for (let index = 0; index < source.length;) {
    const character = String.fromCodePoint(source.codePointAt(index));
    const folded = character.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
    let emitted = false;
    for (const part of folded) {
      if (!/[\p{L}\p{N}+#%]/u.test(part)) continue;
      if (pendingSpace && text) { text += " "; map.push(index); }
      pendingSpace = false;
      text += part;
      for (let unit = 0; unit < part.length; unit += 1) map.push(index);
      emitted = true;
    }
    // Combining marks fold away without breaking the word they belong to.
    if (!emitted && !/\p{M}/u.test(character)) pendingSpace = true;
    index += character.length;
  }
  return { text, map };
}

export const normalize = (value) => normalizeWithMap(value).text;

// A deliberately light stemmer: enough to match "achieved" with "achievements".
export function stem(word) {
  if (word.length < 5 || /\d/.test(word)) return word;
  let result = word
    .replace(/(ment|ments)$/, "")
    .replace(/(ations|ation)$/, "ate")
    .replace(/ies$/, "y")
    .replace(/(ing|ed|es|s)$/, "");
  if (result.length < 3) result = word;
  return result.replace(/e$/, "");
}

export function tokenize(value, { keepStopwords = false } = {}) {
  const words = normalize(value).split(" ").filter(Boolean);
  return (keepStopwords ? words : words.filter((word) => !STOPWORDS.has(word))).map(stem);
}

export function numbersIn(value) {
  const matches = String(value ?? "").match(/\d+(?:[.,]\d+)*/g) || [];
  return new Set(matches.map((match) => match.replace(/,(?=\d{3}\b)/g, "")));
}

export function jaccard(left, right) {
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const item of left) if (right.has(item)) shared += 1;
  return shared / (left.size + right.size - shared);
}

export function containment(part, whole) {
  if (!part.size) return 0;
  let shared = 0;
  for (const item of part) if (whole.has(item)) shared += 1;
  return shared / part.size;
}

export function sameSet(left, right) {
  return left.size === right.size && [...left].every((item) => right.has(item));
}
