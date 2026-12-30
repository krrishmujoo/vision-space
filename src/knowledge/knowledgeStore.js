import { requestToPromise as req, transact } from "../lib/indexedDb.js";
import { KNOWLEDGE_DATABASE, RECORD_VERSION } from "./database.js";
import { findRelations, indexForComparison } from "./compare.js";
import { CATEGORY_IDS, TEMPORAL_IDS } from "./categories.js";
import { detectSensitive, maskSensitive, needsIndividualReview } from "./sensitive.js";
import { FACT_LIMITS } from "./schema.js";
import { cleanText, normalize, truncate } from "./text.js";

const run = (stores, mode, operation) => transact(KNOWLEDGE_DATABASE, stores, mode, operation);
const newId = () => globalThis.crypto.randomUUID();
const now = () => new Date().toISOString();
const byNewest = (a, b) => b.createdAt.localeCompare(a.createdAt);

async function deleteByIndex(store, index, value) {
  for (const key of await req(store.index(index).getAllKeys(value))) await req(store.delete(key));
}

// ---------------------------------------------------------------- documents and pages

export async function createDocument(record, file) {
  const document = { version: RECORD_VERSION, status: "queued", error: null, pageCount: 0, metadata: {}, summary: [], createdAt: now(), ...record };
  await run(["documents", "files"], "readwrite", async (stores) => {
    await req(stores.documents.add(document));
    await req(stores.files.put({ documentId: document.id, blob: file }));
  });
  return document;
}

export const listDocuments = async () => (await run("documents", "readonly", (stores) => req(stores.documents.getAll()))).sort(byNewest);
export const getDocument = (id) => run("documents", "readonly", (stores) => req(stores.documents.get(id)));
export const findDocumentByHash = (hash) => run("documents", "readonly", (stores) => req(stores.documents.index("hash").get(hash)));
export const getDocumentFile = async (id) => (await run("files", "readonly", (stores) => req(stores.files.get(id))))?.blob || null;

// Returns null if the document was deleted in the meantime, so late work cannot recreate it.
export function updateDocument(id, patch) {
  return run("documents", "readwrite", async (stores) => {
    const current = await req(stores.documents.get(id));
    if (!current) return null;
    const next = { ...current, ...patch, id };
    await req(stores.documents.put(next));
    return next;
  });
}

export function savePages(documentId, pages) {
  return run(["documents", "pages"], "readwrite", async (stores) => {
    if (!await req(stores.documents.get(documentId))) return;
    for (const page of pages) await req(stores.pages.put({ ...page, documentId }));
  });
}

export const listPages = (documentId) => run("pages", "readonly", (stores) => req(stores.pages.index("documentId").getAll(documentId)));
export const getPages = async (documentId, from, to) => (await listPages(documentId)).filter((page) => page.page >= from && page.page <= to);

export const clearPages = (documentId) => run("pages", "readwrite", (stores) => deleteByIndex(stores.pages, "documentId", documentId));

// ---------------------------------------------------------------- jobs and facts

export async function createJob(documentId, { kind, pages, chunks, model = "" }) {
  const job = { id: newId(), version: RECORD_VERSION, documentId, kind, pages, chunks, model, discarded: 0, merged: 0, invalid: 0, createdAt: now() };
  await run(["documents", "jobs"], "readwrite", async (stores) => {
    if (!await req(stores.documents.get(documentId))) throw new Error("This document was deleted.");
    await req(stores.jobs.add(job));
  });
  return job;
}

export const listJobs = async (documentId) => (await run("jobs", "readonly", (stores) => (documentId ? req(stores.jobs.index("documentId").getAll(documentId)) : req(stores.jobs.getAll())))).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

export const listFacts = async (documentId) => {
  const facts = await run("facts", "readonly", (stores) => (documentId ? req(stores.facts.index("documentId").getAll(documentId)) : req(stores.facts.getAll())));
  return facts.sort((a, b) => a.sources[0].pageStart - b.sources[0].pageStart || (a.position || 0) - (b.position || 0) || a.extractedAt.localeCompare(b.extractedAt));
};

/**
 * Saves a chunk's findings and its progress together. A crash therefore leaves either both or
 * neither, and resuming never repeats or loses a section. `resolve` merges against the facts as
 * they are now, including any the user has already reviewed.
 */
export function commitChunk(job, resolve) {
  return run(["documents", "jobs", "facts"], "readwrite", async (stores) => {
    if (!await req(stores.documents.get(job.documentId))) return false;
    if (resolve) {
      const existing = await req(stores.facts.index("documentId").getAll(job.documentId));
      const result = resolve(existing);
      for (const fact of result.changed) await req(stores.facts.put(fact));
      job.merged += result.merged;
    }
    await req(stores.jobs.put(job));
    return true;
  });
}

export function newFact(finding, { documentId, jobId, model }) {
  return {
    id: newId(),
    version: RECORD_VERSION,
    documentId,
    jobId,
    model,
    memoryId: "",
    status: "pending",
    edited: false,
    extractedAt: now(),
    ...finding
  };
}

/** Forgets undecided findings so a document can be analysed again. Decisions are kept. */
export function clearAnalysis(documentId) {
  return run(["jobs", "facts"], "readwrite", async (stores) => {
    await deleteByIndex(stores.jobs, "documentId", documentId);
    for (const fact of await req(stores.facts.index("documentId").getAll(documentId))) {
      if (fact.status === "pending") await req(stores.facts.delete(fact.id));
    }
  });
}

// ---------------------------------------------------------------- review decisions

export function sanitizeEdits(edits) {
  const clean = {};
  if ("title" in edits) {
    clean.title = truncate(cleanText(edits.title), FACT_LIMITS.title);
    if (!clean.title) throw new Error("Give this fact a title.");
  }
  if ("content" in edits) {
    clean.content = truncate(cleanText(edits.content), FACT_LIMITS.content);
    if (!clean.content) throw new Error("A fact cannot be empty. Reject it instead.");
  }
  if ("date" in edits) clean.date = truncate(cleanText(edits.date), FACT_LIMITS.date);
  if ("category" in edits) {
    if (!CATEGORY_IDS.includes(edits.category)) throw new Error("Choose one of the listed categories.");
    clean.category = edits.category;
  }
  if ("temporal" in edits) {
    if (!TEMPORAL_IDS.includes(edits.temporal)) throw new Error("Choose one of the listed time frames.");
    clean.temporal = edits.temporal;
  }
  return clean;
}

export async function editFact(id, edits) {
  const clean = sanitizeEdits(edits);
  return run("facts", "readwrite", async (stores) => {
    const fact = await req(stores.facts.get(id));
    if (!fact) throw new Error("This fact no longer exists.");
    if (fact.status !== "pending") throw new Error("This fact has already been reviewed.");
    const next = { ...fact, ...clean, edited: true, original: fact.original || { title: fact.title, content: fact.content, category: fact.category, temporal: fact.temporal, date: fact.date } };
    next.sensitive = detectSensitive(next.title, next.content, ...next.sources.map((source) => source.excerpt));
    await req(stores.facts.put(next));
    return next;
  });
}

async function attachEvidence(stores, memoryId, fact, document) {
  const existing = await req(stores.evidence.index("memoryId").getAll(memoryId));
  for (const source of fact.sources) {
    const excerpt = maskSensitive(source.excerpt);
    const known = existing.some((row) => row.documentId === fact.documentId && row.pageStart === source.pageStart && normalize(row.excerpt) === normalize(excerpt));
    if (known) continue;
    await req(stores.evidence.put({
      id: newId(), version: RECORD_VERSION, memoryId, factId: fact.id, documentId: fact.documentId,
      documentName: document?.name || "Unknown document", pageStart: source.pageStart, pageEnd: source.pageEnd,
      excerpt, extractedAt: fact.extractedAt, createdAt: now(), sourceDeleted: false
    }));
  }
}

const REVIEW_STORES = ["documents", "facts", "memories", "evidence"];

async function approveInside(stores, id, { mergeInto, allowSensitive = false, autoMerge = false }) {
  const fact = await req(stores.facts.get(id));
  if (!fact || fact.status !== "pending") return { outcome: "skipped" };
  if (autoMerge ? needsIndividualReview(fact) : fact.sensitive.length && !allowSensitive) return { outcome: "held" };
  let target = mergeInto ? await req(stores.memories.get(mergeInto)) : null;
  if (mergeInto && !target) throw new Error("The matching memory no longer exists. Review this fact again.");
  if (!target && autoMerge) {
    target = findRelations(fact, indexForComparison(await req(stores.memories.getAll()))).duplicates[0] || null;
  }
  const document = await req(stores.documents.get(fact.documentId));
  let memory = target;
  if (!memory) {
    memory = {
      id: newId(), version: RECORD_VERSION, category: fact.category, title: fact.title, content: fact.content, date: fact.date,
      temporal: fact.temporal, basis: fact.basis, confidence: fact.confidence, edited: fact.edited, verification: "approved",
      createdAt: now(), updatedAt: now()
    };
    await req(stores.memories.add(memory));
  }
  await attachEvidence(stores, memory.id, fact, document);
  await req(stores.facts.put({ ...fact, status: "approved", memoryId: memory.id, reviewedAt: now() }));
  return { outcome: target ? "merged" : "created", memory };
}

/** Approves one fact. Pass `mergeInto` to record it as another source for an existing memory. */
export const approveFact = (id, options = {}) => run(REVIEW_STORES, "readwrite", (stores) => approveInside(stores, id, options));

/** Bulk approval leaves out anything that needs individual review, and folds duplicates into existing memories. */
export function approveFacts(ids) {
  return run(REVIEW_STORES, "readwrite", async (stores) => {
    const counts = { created: 0, merged: 0, held: 0, skipped: 0 };
    for (const id of ids) counts[(await approveInside(stores, id, { autoMerge: true })).outcome] += 1;
    return counts;
  });
}

function setStatus(ids, from, to) {
  return run("facts", "readwrite", async (stores) => {
    let changed = 0;
    for (const id of ids) {
      const fact = await req(stores.facts.get(id));
      if (!fact || fact.status !== from) continue;
      await req(stores.facts.put({ ...fact, status: to, reviewedAt: to === "pending" ? "" : now() }));
      changed += 1;
    }
    return changed;
  });
}

export const rejectFacts = (ids) => setStatus(ids, "pending", "rejected");
export const restoreFacts = (ids) => setStatus(ids, "rejected", "pending");

// ---------------------------------------------------------------- confirmed knowledge

/** Approved memories with their sources attached: the only knowledge the companion may read. */
export function listMemories() {
  return run(["memories", "evidence"], "readonly", async (stores) => {
    const memories = await req(stores.memories.getAll());
    const evidence = await req(stores.evidence.getAll());
    const grouped = new Map();
    for (const row of evidence) grouped.set(row.memoryId, [...(grouped.get(row.memoryId) || []), row]);
    return memories.sort(byNewest).map((memory) => ({
      ...memory,
      sources: (grouped.get(memory.id) || []).sort((a, b) => a.documentName.localeCompare(b.documentName) || a.pageStart - b.pageStart)
    }));
  });
}

export async function updateMemory(id, edits) {
  const clean = sanitizeEdits(edits);
  return run("memories", "readwrite", async (stores) => {
    const memory = await req(stores.memories.get(id));
    if (!memory) throw new Error("This memory no longer exists.");
    const next = { ...memory, ...clean, edited: true, updatedAt: now() };
    await req(stores.memories.put(next));
    return next;
  });
}

async function removeMemory(stores, id) {
  await req(stores.memories.delete(id));
  await deleteByIndex(stores.evidence, "memoryId", id);
  for (const fact of await req(stores.facts.index("memoryId").getAll(id))) {
    await req(stores.facts.put({ ...fact, status: "rejected", memoryId: "", reviewedAt: now() }));
  }
}

export const deleteMemory = (id) => run(["memories", "evidence", "facts"], "readwrite", (stores) => removeMemory(stores, id));

const isLive = (row) => !row.sourceDeleted;

/** What deleting a document would affect, split by whether another document still backs it up. */
export async function getDeletionImpact(documentId) {
  const linked = (await listMemories()).filter((memory) => memory.sources.some((source) => source.documentId === documentId && isLive(source)));
  const hasOther = (memory) => memory.sources.some((source) => source.documentId !== documentId && isLive(source));
  return { onlySource: linked.filter((memory) => !hasOther(memory)), alsoElsewhere: linked.filter(hasOther) };
}

/**
 * Deletes a document and everything derived from it that was never approved. Memories survive
 * unless listed in `deleteMemoryIds`, and one that another document supports is never deleted here.
 */
export function deleteDocument(documentId, { deleteMemoryIds = [] } = {}) {
  return run(["documents", "files", "pages", "jobs", "facts", "memories", "evidence"], "readwrite", async (stores) => {
    const doomed = new Set(deleteMemoryIds);
    const rows = await req(stores.evidence.index("documentId").getAll(documentId));
    for (const memoryId of new Set(rows.filter(isLive).map((row) => row.memoryId))) {
      const all = await req(stores.evidence.index("memoryId").getAll(memoryId));
      const elsewhere = all.some((row) => row.documentId !== documentId && isLive(row));
      if (!elsewhere && doomed.has(memoryId)) { await removeMemory(stores, memoryId); continue; }
      for (const row of all.filter((item) => item.documentId === documentId)) {
        // With no other source, keep a marker of where the memory came from but not the text.
        if (elsewhere) await req(stores.evidence.delete(row.id));
        else await req(stores.evidence.put({ ...row, excerpt: "", sourceDeleted: true }));
      }
    }
    for (const name of ["pages", "jobs", "facts"]) await deleteByIndex(stores[name], "documentId", documentId);
    await req(stores.files.delete(documentId));
    await req(stores.documents.delete(documentId));
  });
}

export async function exportKnowledge() {
  return { format: "vision-space-knowledge", version: RECORD_VERSION, exportedAt: now(), memories: await listMemories() };
}
