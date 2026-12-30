import { CATEGORIES, categoryLabel } from "./categories.js";
import { jaccard, tokenize, truncate } from "./text.js";

/*
 * Retrieval has three replaceable parts:
 *   buildCorpus()             everything the companion is allowed to know, as uniform records
 *   createKeywordRetriever()  search(query, { limit }) → [{ record, score }]
 *   buildCompanionContext()   fits the best records into the model's budget
 * An embedding-based retriever only has to provide the same search() method.
 */

const INTENTS = [
  { words: "achieve accomplish accomplishment award win won milestone success proud result", boosts: { achievements: 5, projects: 1.5, career: 1.5 }, completed: true },
  { words: "career job work professional professionally employer employment role company experience resume cv", boosts: { career: 4, achievements: 2, projects: 1.5 } },
  { words: "study studied studying education degree university college school course learn learning qualification", boosts: { education: 5 } },
  { words: "project build building built product app startup ship", boosts: { projects: 5 } },
  { words: "skill ability capability strength tool technology language good", boosts: { skills: 5 } },
  { words: "hobby hobbies interest enjoy like love music art creative fun", boosts: { interests: 5 } },
  { words: "goal goals ambition aspire aspiration want hope plan future direction", boosts: { goals: 5, vision: 3 } },
  { words: "vision dream longterm purpose legacy decade", boosts: { vision: 5, goals: 2 } },
  { words: "priority priorities focus focused now currently today week month", boosts: { priorities: 5, projects: 1 } },
  { words: "prefer preference style communicate", boosts: { preferences: 5 } },
  { words: "memory memories remember moment experience travel life event", boosts: { experiences: 4 } },
  { words: "background born origin live family name", boosts: { identity: 5 } }
].map((intent) => ({ ...intent, words: new Set(tokenize(intent.words, { keepStopwords: true })) }));

const OVERVIEW = /\b(?:who am i|about me|know (?:about )?me|describe me|my profile|summari[sz]e me|introduce me)\b/i;

function sourceLabel(sources = []) {
  const named = new Map();
  for (const source of sources) {
    const pages = source.pageStart === source.pageEnd ? `p. ${source.pageStart}` : `pp. ${source.pageStart}–${source.pageEnd}`;
    const entry = named.get(source.documentName) || { pages: new Set(), deleted: source.sourceDeleted };
    entry.pages.add(pages);
    named.set(source.documentName, entry);
  }
  return [...named].map(([name, entry]) => `${name}, ${[...entry.pages].join(", ")}${entry.deleted ? " (document since deleted)" : ""}`).join("; ");
}

const PROFILE_CATEGORY = { longTermVision: "vision" };
const paragraphs = (text) => String(text || "").split(/\n+/).map((line) => line.trim()).filter(Boolean);

export function buildCorpus({ memories = [], profile = null, profileFields = [], goals = [], reflections = [], sections = [] }) {
  const records = memories.map((memory) => ({
    id: `memory:${memory.id}`, memoryId: memory.id, kind: "memory", category: memory.category, temporal: memory.temporal,
    title: memory.title, content: memory.content, date: memory.date, basis: memory.basis, source: sourceLabel(memory.sources) || "Approved memory"
  }));
  for (const field of profileFields) {
    const category = PROFILE_CATEGORY[field.key] || CATEGORIES.find((item) => item.profileField === field.key)?.id || "identity";
    paragraphs(profile?.[field.key]).forEach((content, index) => records.push({
      id: `profile:${field.key}:${index}`, kind: "profile", category, temporal: "", title: field.label, content, source: `Your profile, ${field.label}`
    }));
  }
  const goalTime = { Completed: "historical", "In progress": "current" };
  for (const goal of goals) records.push({ id: `goal:${goal.id}`, kind: "goal", category: goal.status === "Completed" ? "achievements" : "goals", temporal: goalTime[goal.status] || "aspiration", title: goal.title || "", content: goal.note || goal.title || "", source: `Your journey, status: ${goal.status || "Direction"}` });
  for (const reflection of reflections) records.push({ id: `reflection:${reflection.id}`, kind: "reflection", category: reflection.type === "Achievement" ? "achievements" : "experiences", temporal: "", title: reflection.title || "", content: reflection.body || reflection.title || "", date: String(reflection.createdAt || "").slice(0, 10), source: `Your archive, ${reflection.type || "Reflection"}` });
  for (const section of sections) records.push({ id: `section:${section.id}`, kind: "section", category: "vision", temporal: "aspiration", title: section.title || "", content: [section.subtitle, section.body].filter(Boolean).join(" "), source: "Your vision board" });
  return records.filter((record) => record.content.trim());
}

export function createKeywordRetriever(records) {
  const documents = records.map((record) => {
    const title = tokenize(record.title);
    const body = tokenize(record.content);
    const counts = new Map();
    for (const [tokens, weight] of [[title, 2], [body, 1], [tokenize(categoryLabel(record.category)), 0.5], [tokenize(record.source), 0.3]]) {
      for (const token of tokens) counts.set(token, (counts.get(token) || 0) + weight);
    }
    return { record, counts, length: title.length + body.length || 1, tokens: new Set([...title, ...body]) };
  });
  const average = documents.reduce((sum, item) => sum + item.length, 0) / (documents.length || 1);
  const frequency = new Map();
  for (const item of documents) for (const token of item.counts.keys()) frequency.set(token, (frequency.get(token) || 0) + 1);

  return {
    search(query, { limit = 12 } = {}) {
      const tokens = [...new Set(tokenize(query))];
      const words = new Set(tokenize(query, { keepStopwords: true }));
      const intents = INTENTS.filter((intent) => [...intent.words].some((word) => words.has(word)));
      const overview = OVERVIEW.test(query);
      const wantsCompleted = intents.some((intent) => intent.completed);
      const scored = [];
      for (const item of documents) {
        let score = 0;
        for (const token of tokens) {
          const count = item.counts.get(token);
          if (!count) continue;
          const seen = frequency.get(token);
          const rarity = Math.log(1 + (documents.length - seen + 0.5) / (seen + 0.5));
          score += rarity * (count * 2.2) / (count + 1.2 * (0.25 + 0.75 * item.length / average));
        }
        for (const intent of intents) score += intent.boosts[item.record.category] || 0;
        if (overview) score += item.record.kind === "section" ? 0.5 : 2;
        if (score <= 0) continue;
        if (wantsCompleted && item.record.temporal === "aspiration") score *= 0.4;
        // Confirmed personal records outrank the board's broad statements of intent.
        score *= { memory: 1.2, profile: 1.1, section: 0.6 }[item.record.kind] || 1;
        scored.push({ record: item.record, score, tokens: item.tokens });
      }
      scored.sort((a, b) => b.score - a.score || a.record.id.localeCompare(b.record.id));

      const chosen = [];
      const perCategory = new Map();
      for (const candidate of scored) {
        if (chosen.length >= limit) break;
        if (chosen.some((item) => jaccard(item.tokens, candidate.tokens) > 0.8)) continue;
        const count = perCategory.get(candidate.record.category) || 0;
        // An overview should touch many parts of a life rather than list one of them.
        if (overview && count >= 2) continue;
        perCategory.set(candidate.record.category, count + 1);
        chosen.push(candidate);
      }
      return chosen.map(({ record, score }) => ({ record, score }));
    }
  };
}

/**
 * Builds the bounded context for one question. `memories` must be the approved memories only;
 * pending and rejected facts live in another store and are never passed in.
 */
export function buildCompanionContext(question, workspace, { previousQuestion = "", limit = 12, budget = 6000, createRetriever = createKeywordRetriever } = {}) {
  const corpus = buildCorpus(workspace);
  // "Tell me more about that" only makes sense together with the question before it.
  const query = tokenize(question).length < 3 && previousQuestion ? `${question} ${previousQuestion}` : question;
  const records = [];
  let used = 0;
  for (const { record } of createRetriever(corpus).search(query, { limit })) {
    const entry = { ref: `K${records.length + 1}`, ...record, title: truncate(record.title, 120), content: truncate(record.content, 700), source: truncate(record.source, 200) };
    const cost = entry.title.length + entry.content.length + entry.source.length + 60;
    if (used + cost > budget) continue;
    used += cost;
    records.push(entry);
  }
  return {
    overview: {
      chapters: (workspace.sections || []).slice(0, 10).map((section) => truncate(section.title, 80)),
      directions: (workspace.goals || []).slice(0, 12).map((goal) => truncate(`${goal.title} (${goal.status || "Direction"})`, 110))
    },
    preferences: truncate(workspace.profile?.assistantPreferences || "", 700),
    records
  };
}

/** Links [K1]-style citations in a reply to the records that were actually supplied. */
export function resolveCitations(reply, records) {
  const known = new Map(records.map((record) => [record.ref, record]));
  const cited = new Set();
  const text = String(reply || "").replace(/\s*\[(K\d+(?:\s*[,;]\s*K\d+)*)\]/g, (match, list) => {
    const refs = list.split(/\s*[,;]\s*/).filter((ref) => known.has(ref));
    refs.forEach((ref) => cited.add(ref));
    return refs.length ? ` [${refs.join(", ")}]` : "";
  });
  return {
    text: text.trim(),
    sources: records.map(({ ref, title, source, temporal, memoryId }) => ({ ref, title, source, temporal, memoryId: memoryId || "", cited: cited.has(ref) }))
  };
}

/**
 * Drops earlier answers that relied on a memory which has since been deleted or changed, so the
 * companion cannot go on repeating it from the conversation history.
 */
export function usableHistory(messages, memories) {
  const current = new Map(memories.map((memory) => [memory.id, memory.updatedAt]));
  return messages.filter((message) => (message.sources || []).every((source) => !source.memoryId
    || (current.has(source.memoryId) && !(message.createdAt && current.get(source.memoryId) > message.createdAt))));
}
