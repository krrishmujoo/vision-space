import { KNOWLEDGE_LIMITS, OCR_LANGUAGE, VENDOR_BASE } from "./config.js";
import { ImportError, throwIfAborted } from "./errors.js";
import { openPdf, tidyPageText } from "./pdf.js";

// Every Tesseract file is served from this app's own origin. Without these paths the library
// would silently download its engine and language data from a public CDN.
export async function createTesseractEngine({ base = VENDOR_BASE, language = OCR_LANGUAGE, onProgress } = {}) {
  const { createWorker } = await import("tesseract.js");
  const root = new URL(`${base}tesseract/`, globalThis.location?.href).href;
  let failed;
  const failure = new Promise((_, reject) => { failed = reject; });
  failure.catch(() => {});
  const worker = await Promise.race([
    createWorker(language, 1, {
      workerPath: `${root}worker.min.js`, corePath: `${root}core`, langPath: `${root}lang`,
      workerBlobURL: false, gzip: true, cacheMethod: "none",
      logger: (event) => { if (event.status === "recognizing text") onProgress?.(event.progress); },
      errorHandler: (error) => failed(new Error(String(error)))
    }),
    failure
  ]);
  return {
    async recognize(canvas) {
      const { data } = await Promise.race([worker.recognize(canvas), failure]);
      return { text: data.text || "", confidence: data.confidence || 0 };
    },
    terminate: () => worker.terminate()
  };
}

async function renderPage(pdf, number, limits) {
  const page = await pdf.getPage(number);
  const natural = page.getViewport({ scale: 1 });
  const scale = Math.min(limits.ocrScale, Math.sqrt(limits.ocrMaxPixels / (natural.width * natural.height)));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport, background: "#ffffff" }).promise;
  page.cleanup();
  return canvas;
}

async function openRenderer(file, { signal, limits }) {
  const { pdf, close } = await openPdf(file, { signal });
  return { render: (number) => renderPage(pdf, number, limits), close };
}

export function judgeOcr({ text, confidence }, limits = KNOWLEDGE_LIMITS) {
  const tidy = tidyPageText(text);
  const characters = tidy.replace(/\s/g, "").length;
  if (characters < limits.minPageCharacters) return { text: "", characters: 0, status: "ocr-failed", confidence, error: "OCR found no readable text on this page." };
  if (confidence < limits.ocrMinConfidence) return { text: "", characters: 0, status: "ocr-failed", confidence, error: `OCR could not read this page reliably (${Math.round(confidence)}% confidence).` };
  return { text: tidy, characters, status: "ocr", confidence, error: "" };
}

/** Reads scanned pages one at a time, saving each before starting the next. */
export async function runOcr(file, pageNumbers, { signal, limits = KNOWLEDGE_LIMITS, onPage, onProgress, createEngine = createTesseractEngine, createRenderer = openRenderer } = {}) {
  throwIfAborted(signal);
  const renderer = await createRenderer(file, { signal, limits });
  let engine = null;
  // Recognition cannot be paused, so cancelling terminates the worker and rejects immediately.
  let cancel;
  const cancelled = new Promise((_, reject) => {
    cancel = () => { engine?.terminate(); reject(new DOMException("Cancelled", "AbortError")); };
    signal?.addEventListener("abort", cancel, { once: true });
  });
  cancelled.catch(() => {});
  const results = [];
  try {
    const starting = createEngine({ onProgress: (fraction) => onProgress?.(results.length + fraction, pageNumbers.length) });
    starting.then((ready) => { if (signal?.aborted) ready.terminate(); }, () => {});
    try { engine = await Promise.race([starting, cancelled]); } catch (error) {
      throwIfAborted(signal);
      throw new ImportError("OCR_UNAVAILABLE", "Local OCR could not start. Run npm install again, then retry.");
    }
    for (const number of pageNumbers) {
      throwIfAborted(signal);
      let judged;
      try {
        const canvas = await Promise.race([renderer.render(number), cancelled]);
        judged = judgeOcr(await Promise.race([engine.recognize(canvas), cancelled]), limits);
        canvas.width = 0;
      } catch (error) {
        throwIfAborted(signal);
        judged = { text: "", characters: 0, status: "ocr-failed", confidence: 0, error: "OCR failed on this page." };
      }
      const record = { page: number, method: "ocr", ...judged };
      results.push(record);
      await onPage?.(record);
      onProgress?.(results.length, pageNumbers.length);
    }
    return results;
  } finally {
    signal?.removeEventListener("abort", cancel);
    engine?.terminate();
    await renderer.close();
  }
}
