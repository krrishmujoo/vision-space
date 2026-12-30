import * as defaultStore from "./knowledgeStore.js";
import { AI_UNAVAILABLE, localAi } from "./aiClient.js";
import { buildChunks } from "./chunking.js";
import { mergeFindings } from "./compare.js";
import { KNOWLEDGE_LIMITS } from "./config.js";
import { ImportError, isAbort, throwIfAborted } from "./errors.js";
import { runOcr as defaultOcr } from "./ocr.js";
import { extractPdf as defaultExtract, hashFile, validatePdf } from "./pdf.js";
import { extractChunk } from "./pipeline.js";

/*
 * Document status:
 *   queued → extracting → analysing → ready
 *   needs-ocr     no text layer; waiting for the user to start OCR
 *   ocr           reading scanned pages
 *   waiting-ai    text is saved, the local model is not reachable
 *   partial       finished, but some sections failed and can be retried
 *   interrupted   the page closed mid-way; resumes from the last saved section
 *   cancelled / failed / no-text
 */
export const ACTIVE_STATUSES = new Set(["queued", "extracting", "ocr", "analysing"]);
const usable = (page) => (page.status === "text" || page.status === "ocr") && page.text;
const lockName = (id) => `vision-space-import-${id}`;

export function createImportEngine({ store = defaultStore, ai = localAi, extractPdf = defaultExtract, runOcr = defaultOcr, limits = KNOWLEDGE_LIMITS, locks = globalThis.navigator?.locks } = {}) {
  const listeners = new Set();
  const running = new Map();
  let queue = Promise.resolve();
  let snapshot = { revision: 0, progress: {} };

  function publish(patch) {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) listener();
  }
  const changed = () => publish({ revision: snapshot.revision + 1 });
  function report(id, progress) {
    const next = { ...snapshot.progress };
    if (progress) next[id] = progress; else delete next[id];
    publish({ progress: next });
  }
  async function setStatus(id, status, error = null, extra = {}) {
    const result = await store.updateDocument(id, { status, error, ...extra });
    changed();
    return result;
  }

  async function withLock(id, work) {
    if (!locks) return work();
    return locks.request(lockName(id), { ifAvailable: true }, (lock) => {
      if (!lock) throw new ImportError("BUSY", "This document is being processed in another tab.");
      return work();
    });
  }

  // One document at a time: a small local model gains nothing from parallel requests.
  function enqueue(id, work) {
    if (running.has(id)) return running.get(id).finished;
    const controller = new AbortController();
    const entry = { controller, started: false };
    running.set(id, entry);
    const task = async () => {
      if (running.get(id) !== entry) return; // Cancelled or deleted while waiting its turn.
      entry.started = true;
      try {
        throwIfAborted(controller.signal);
        await withLock(id, () => work(controller.signal));
      } catch (error) {
        if (error?.code === "BUSY") return;
        if (isAbort(error)) await setStatus(id, "cancelled");
        else if (error?.code === AI_UNAVAILABLE) await setStatus(id, "waiting-ai", { code: error.code, message: error.message });
        else await setStatus(id, "failed", { code: error?.code || "UNKNOWN", message: error instanceof ImportError ? error.message : `Something went wrong: ${error?.message || "unknown error"}` });
      } finally {
        // Kept on the document so lists never have to load page text just to count pages.
        const pages = await store.listPages(id);
        await store.updateDocument(id, { unreadPages: pages.filter((page) => page.status === "scanned" || page.status === "ocr-failed").length });
        running.delete(id);
        report(id, null);
        changed();
      }
    };
    entry.finished = queue.then(task, task).catch(() => {});
    queue = entry.finished;
    return entry.finished;
  }

  async function readText(id, signal) {
    await setStatus(id, "extracting");
    await store.clearPages(id);
    const file = await store.getDocumentFile(id);
    if (!file) throw new ImportError("MISSING_FILE", "The original file is no longer stored in this browser.");
    let done = 0;
    await extractPdf(file, {
      signal,
      limits,
      onOpen: async ({ pageCount, metadata }) => { await store.updateDocument(id, { pageCount, metadata }); changed(); },
      onPages: async (pages, total) => {
        await store.savePages(id, pages);
        done += pages.length;
        report(id, { stage: "extracting", done, total });
      }
    });
    await store.updateDocument(id, { textReady: true });
  }

  async function analyse(id, signal) {
    const document = await store.getDocument(id);
    if (!document) return;
    const pages = await store.listPages(id);
    const readable = pages.filter(usable);
    if (!readable.length) {
      if (pages.some((page) => page.status === "scanned")) { await setStatus(id, "needs-ocr"); return; }
      if (pages.some((page) => page.status === "ocr-failed")) {
        await setStatus(id, "no-text", { code: "OCR_FAILED", message: "OCR could not read any text in this document. Nothing was extracted." });
        return;
      }
      await setStatus(id, "no-text", { code: "NO_TEXT", message: pages.some((page) => page.status === "error") ? "The pages of this PDF could not be read." : "This PDF has no text or images to read." });
      return;
    }
    await setStatus(id, "analysing");

    const jobs = await store.listJobs(id);
    const covered = new Set(jobs.flatMap((job) => job.pages));
    const fresh = readable.filter((page) => !covered.has(page.page));
    if (fresh.length) {
      const chunks = buildChunks(fresh, { size: limits.chunkCharacters, overlap: limits.chunkOverlap });
      jobs.push(await store.createJob(id, { kind: fresh.some((page) => page.method === "ocr") ? "ocr" : "text", pages: fresh.map((page) => page.page), chunks }));
    }
    const total = jobs.reduce((sum, job) => sum + job.chunks.length, 0);
    let done = jobs.reduce((sum, job) => sum + job.chunks.filter((chunk) => chunk.status === "done").length, 0);
    report(id, { stage: "analysing", done, total });
    if (done < total) {
      const model = await ai.check(signal);
      const summaries = [...(document.summary || [])];
      for (const job of jobs) {
        job.model = model;
        for (const chunk of job.chunks) {
          if (chunk.status === "done") continue;
          throwIfAborted(signal);
          let result = null;
          try {
            result = await extractChunk(chunk, readable, { ai, signal, limits });
            throwIfAborted(signal);
            Object.assign(chunk, { status: "done", error: "" });
            job.discarded += result.discarded;
            job.invalid += result.invalid;
          } catch (error) {
            if (isAbort(error) || error?.code === AI_UNAVAILABLE) throw error;
            Object.assign(chunk, { status: "failed", error: error.message });
          }
          const kept = await store.commitChunk(job, result && ((existing) => mergeFindings(existing, result.findings, (finding) => store.newFact(finding, { documentId: id, jobId: job.id, model }))));
          if (!kept) return; // The document was deleted while the model was working.
          if (result?.summaries.length && summaries.length < 4) {
            summaries.push(...result.summaries.slice(0, 1));
            await store.updateDocument(id, { summary: summaries });
          }
          done += 1;
          report(id, { stage: "analysing", done, total });
          changed();
        }
      }
    }
    const failed = jobs.flatMap((job) => job.chunks).filter((chunk) => chunk.status === "failed").length;
    await setStatus(id, failed ? "partial" : "ready", failed ? { code: "SECTIONS_FAILED", message: `${failed} of ${total} sections could not be analysed. The rest are ready to review.` } : null, { analysedAt: new Date().toISOString() });
  }

  async function process(id, signal) {
    const document = await store.getDocument(id);
    if (!document) return;
    if (!document.textReady) await readText(id, signal);
    throwIfAborted(signal);
    await analyse(id, signal);
  }

  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    getSnapshot: () => snapshot,
    notify: changed,
    isRunning: (id) => running.has(id),

    /** Validates and stores each file, then processes them in turn. Resolves once all are stored. */
    async addFiles(files) {
      const outcomes = [];
      for (const file of files) {
        try {
          await validatePdf(file, limits);
          const hash = await hashFile(file);
          const existing = await store.findDocumentByHash(hash);
          if (existing) { outcomes.push({ name: file.name, outcome: "duplicate", documentId: existing.id, message: `Already imported as “${existing.name}”.` }); continue; }
          try { await globalThis.navigator?.storage?.persist?.(); } catch { /* best effort */ }
          const document = await store.createDocument({ id: globalThis.crypto.randomUUID(), hash, name: file.name, size: file.size }, file);
          changed();
          outcomes.push({ name: file.name, outcome: "added", documentId: document.id });
          enqueue(document.id, (signal) => process(document.id, signal));
        } catch (error) {
          outcomes.push({ name: file.name, outcome: "rejected", code: error.code, message: error.message || "This file could not be imported." });
        }
      }
      return outcomes;
    },
    /** Continues from wherever a document stopped: nothing already saved is repeated. */
    async retry(id) {
      if (running.has(id)) return;
      for (const job of await store.listJobs(id)) {
        if (!job.chunks.some((chunk) => chunk.status === "failed")) continue;
        for (const chunk of job.chunks) if (chunk.status === "failed") chunk.status = "pending";
        await store.commitChunk(job);
      }
      await setStatus(id, "queued");
      return enqueue(id, (signal) => process(id, signal));
    },
    async analyseAgain(id) {
      if (running.has(id)) return;
      await store.clearAnalysis(id);
      await store.updateDocument(id, { summary: [] });
      return this.retry(id);
    },
    async startOcr(id) {
      if (running.has(id)) return;
      await setStatus(id, "queued");
      return enqueue(id, async (signal) => {
        const pending = (await store.listPages(id)).filter((page) => page.status === "scanned" || page.status === "ocr-failed").map((page) => page.page);
        if (pending.length) {
          await setStatus(id, "ocr");
          report(id, { stage: "ocr", done: 0, total: pending.length });
          await runOcr(await store.getDocumentFile(id), pending, {
            signal,
            limits,
            onPage: (page) => store.savePages(id, [page]),
            onProgress: (done, total) => report(id, { stage: "ocr", done, total })
          });
        }
        throwIfAborted(signal);
        await analyse(id, signal);
      });
    },
    async cancel(id) {
      const entry = running.get(id);
      if (!entry) return;
      if (entry.started) { entry.controller.abort(); return entry.finished; }
      running.delete(id);
      await setStatus(id, "cancelled");
    },
    async remove(id, options) {
      const entry = running.get(id);
      if (entry?.started) { entry.controller.abort(); await entry.finished; }
      running.delete(id);
      await store.deleteDocument(id, options);
      changed();
    },
    /** Marks work that stopped because the page closed, unless another tab still holds it. */
    async recover() {
      for (const document of await store.listDocuments()) {
        if (!ACTIVE_STATUSES.has(document.status) || running.has(document.id)) continue;
        const interrupt = () => setStatus(document.id, "interrupted", { code: "INTERRUPTED", message: "Processing stopped when Vision Space was closed. Your progress is saved." });
        if (locks) await locks.request(lockName(document.id), { ifAvailable: true }, (lock) => (lock ? interrupt() : undefined));
        else await interrupt();
      }
    }
  };
}

// One engine per page, so imports keep running while the user visits other parts of the app.
export const importEngine = createImportEngine();
