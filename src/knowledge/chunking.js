import { KNOWLEDGE_LIMITS } from "./config.js";

// Splits a page into lines, then sentences, then hard slices. Each unit keeps its offsets.
function unitsForPage(page, maximum) {
  const units = [];
  const push = (start, end) => {
    if (!page.text.slice(start, end).trim()) return;
    for (let at = start; at < end; at += maximum) units.push({ page: page.page, start: at, end: Math.min(end, at + maximum) });
  };
  for (const line of page.text.matchAll(/[^\n]+\n*/g)) {
    const start = line.index;
    if (line[0].length <= 400) { push(start, start + line[0].length); continue; }
    for (const sentence of line[0].matchAll(/[\s\S]+?(?:[.!?](?=\s)\s*|$)/g)) {
      if (sentence[0]) push(start + sentence.index, start + sentence.index + sentence[0].length);
    }
  }
  return units;
}

function toSegments(units) {
  const segments = [];
  for (const unit of units) {
    const last = segments[segments.length - 1];
    if (last && last.page === unit.page) last.end = unit.end;
    else segments.push({ ...unit });
  }
  return segments;
}

const describe = (segments, index) => ({
  index,
  segments,
  pageStart: segments[0].page,
  pageEnd: segments[segments.length - 1].page,
  status: "pending",
  error: ""
});

/**
 * Chunks are stored as page offsets rather than copied text, so a finding can always be
 * traced back to its page and the document text is held in exactly one place.
 */
export function buildChunks(pages, options = {}) {
  const size = options.size || KNOWLEDGE_LIMITS.chunkCharacters;
  const overlap = Math.min(options.overlap ?? KNOWLEDGE_LIMITS.chunkOverlap, Math.floor(size / 3));
  const units = pages.filter((page) => page.text?.trim()).flatMap((page) => unitsForPage(page, size));
  const chunks = [];
  let current = [];
  let length = 0;
  let fresh = 0;
  const flush = () => { if (fresh) chunks.push(describe(toSegments(current), chunks.length)); };
  for (const unit of units) {
    const unitLength = unit.end - unit.start;
    if (current.length && length + unitLength > size) {
      flush();
      const carried = [];
      let carriedLength = 0;
      for (let index = current.length - 1; index >= 0; index -= 1) {
        const candidate = current[index].end - current[index].start;
        if (carriedLength + candidate > overlap || carriedLength + candidate + unitLength > size) break;
        carried.unshift(current[index]);
        carriedLength += candidate;
      }
      current = carried;
      length = carriedLength;
      fresh = 0;
    }
    current.push(unit);
    length += unitLength;
    fresh += 1;
  }
  flush();
  return chunks;
}

const pageLookup = (pages) => new Map(pages.map((page) => [page.page, page.text || ""]));

export function chunkSegments(chunk, pages) {
  const lookup = pageLookup(pages);
  return chunk.segments.map((segment) => ({ page: segment.page, text: (lookup.get(segment.page) || "").slice(segment.start, segment.end) }));
}

export function chunkText(chunk, pages) {
  return chunkSegments(chunk, pages).map((segment) => `[Page ${segment.page}]\n${segment.text.trim()}`).join("\n\n");
}

// Used when a section overwhelms the model: halve it instead of losing it.
export function splitChunk(chunk, pages) {
  const slices = chunk.segments.map((segment) => ({ page: segment.page, start: segment.start, end: segment.end }));
  const total = slices.reduce((sum, slice) => sum + slice.end - slice.start, 0);
  if (total < KNOWLEDGE_LIMITS.minChunkCharactersToSplit) return null;
  const lookup = pageLookup(pages);
  const units = slices.flatMap((slice) => unitsForPage({ page: slice.page, text: (lookup.get(slice.page) || "").slice(0, slice.end) }, total)
    .filter((unit) => unit.end > slice.start)
    .map((unit) => ({ ...unit, start: Math.max(unit.start, slice.start) })));
  if (units.length < 2) return null;
  let running = 0;
  let cut = 1;
  for (let index = 0; index < units.length - 1; index += 1) {
    running += units[index].end - units[index].start;
    cut = index + 1;
    if (running >= total / 2) break;
  }
  return [units.slice(0, cut), units.slice(cut)].map((part) => describe(toSegments(part), chunk.index));
}
