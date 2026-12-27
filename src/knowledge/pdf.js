import { INSTANCE } from "../../instance.config.js";
import { KNOWLEDGE_LIMITS, VENDOR_BASE } from "./config.js";
import { ImportError, throwIfAborted } from "./errors.js";
import { cleanText, truncate } from "./text.js";

let library;
// Loaded on first use so PDF.js stays out of the main bundle. The legacy build covers older browsers.
export async function loadPdfLibrary() {
  if (!library) {
    library = (async () => {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      if (typeof window !== "undefined" && typeof Worker !== "undefined") {
        pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
      }
      return pdfjs;
    })().catch((error) => { library = null; throw error; });
  }
  return library;
}

export async function validatePdf(file, limits = KNOWLEDGE_LIMITS) {
  if (!file.size) throw new ImportError("EMPTY_FILE", "This file is empty.");
  if (file.size > limits.maxFileBytes) throw new ImportError("TOO_LARGE", `This file is larger than the ${Math.round(limits.maxFileBytes / 1048576)} MB import limit.`);
  // The name and MIME type are claims; the signature is what the file actually is.
  const head = new TextDecoder("latin1").decode(await file.slice(0, 1024).arrayBuffer());
  if (!head.includes("%PDF-")) throw new ImportError("NOT_A_PDF", "This is not a PDF file, whatever its name says.");
}

export async function hashFile(file) {
  if (!globalThis.crypto?.subtle) throw new ImportError("INSECURE_CONTEXT", `Importing needs a secure page. Open Vision Space at http://localhost:${INSTANCE.appPort} or over HTTPS.`);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function describePdfError(error, pdfjs) {
  if (error instanceof ImportError || error?.name === "AbortError") return error;
  if (error?.name === "PasswordException" || (pdfjs?.PasswordException && error instanceof pdfjs.PasswordException)) {
    return new ImportError("ENCRYPTED", "This PDF is password-protected. Save an unlocked copy and import that instead.");
  }
  if (error?.name === "InvalidPDFException" || error?.name === "FormatError") return new ImportError("MALFORMED", "This PDF is damaged and could not be read.");
  return new ImportError("PDF_FAILED", "This PDF could not be read. It may be damaged or use an unsupported format.");
}

export async function openPdf(file, { assetBase = VENDOR_BASE, signal } = {}) {
  throwIfAborted(signal);
  const pdfjs = await loadPdfLibrary();
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: `${assetBase}pdfjs/cmaps/`,
    standardFontDataUrl: `${assetBase}pdfjs/standard_fonts/`,
    wasmUrl: `${assetBase}pdfjs/wasm/`,
    iccUrl: `${assetBase}pdfjs/iccs/`,
    enableXfa: false,
    verbosity: 0
  });
  const cancel = () => { task.destroy().catch(() => {}); };
  signal?.addEventListener("abort", cancel, { once: true });
  const close = async () => { signal?.removeEventListener("abort", cancel); await task.destroy().catch(() => {}); };
  try { return { pdf: await task.promise, pdfjs, close }; } catch (error) {
    await close();
    throwIfAborted(signal);
    throw describePdfError(error, pdfjs);
  }
}

export function joinTextItems(items) {
  let text = "";
  let previousY = null;
  let previousHeight = 0;
  for (const item of items) {
    if (typeof item.str !== "string") continue;
    const y = item.transform?.[5] ?? null;
    if (item.str && previousY !== null && y !== null) {
      const drop = Math.abs(previousY - y);
      if (drop > Math.max(previousHeight, item.height || 0) * 1.9 && text && !text.endsWith("\n\n")) text += text.endsWith("\n") ? "\n" : "\n\n";
    }
    text += item.str;
    if (item.str && y !== null) { previousY = y; previousHeight = item.height || previousHeight; }
    if (item.hasEOL && !text.endsWith("\n\n")) text += "\n";
  }
  return tidyPageText(text);
}

export function tidyPageText(text) {
  return text
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "")
    .replace(/(\p{Ll})-\n(\p{Ll})/gu, "$1$2")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// A page with a few characters is a scan only if it also holds an image; a page with none may
// hold outlined text, so anything drawn on it is worth offering to OCR.
async function classifySparsePage(page, pdfjs, characters) {
  const { OPS } = pdfjs;
  const images = [OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject];
  const drawn = [...images, OPS.constructPath, OPS.shadingFill, OPS.showText];
  const used = new Set((await page.getOperatorList()).fnArray);
  if ((characters ? images : drawn).some((operation) => operation !== undefined && used.has(operation))) return "scanned";
  return characters ? "text" : "blank";
}

/**
 * Extracts text page by page. Page status is one of:
 *   text  – usable text layer        scanned – something is drawn but there is no usable text
 *   blank – nothing on the page      error   – this page could not be read
 */
export async function extractPdf(file, { limits = KNOWLEDGE_LIMITS, signal, onOpen, onPages, assetBase } = {}) {
  const { pdf, pdfjs, close } = await openPdf(file, { signal, assetBase });
  try {
    if (pdf.numPages > limits.maxPages) throw new ImportError("TOO_MANY_PAGES", `This PDF has ${pdf.numPages} pages. The import limit is ${limits.maxPages}.`);
    const raw = await pdf.getMetadata().catch(() => ({ info: {} }));
    const metadata = {};
    for (const [key, name] of [["title", "Title"], ["author", "Author"], ["subject", "Subject"], ["created", "CreationDate"], ["producer", "Producer"]]) {
      const value = cleanText(typeof raw.info?.[name] === "string" ? raw.info[name] : "");
      if (value) metadata[key] = truncate(value, 200);
    }
    await onOpen?.({ pageCount: pdf.numPages, metadata });
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      throwIfAborted(signal);
      let record;
      try {
        const page = await pdf.getPage(number);
        const text = joinTextItems((await page.getTextContent()).items);
        const visible = text.replace(/\s/g, "").length;
        const status = visible < limits.minPageCharacters ? await classifySparsePage(page, pdfjs, visible) : "text";
        record = { page: number, text, characters: visible, status, method: "text-layer" };
        page.cleanup();
      } catch (error) {
        throwIfAborted(signal);
        record = { page: number, text: "", characters: 0, status: "error", method: "text-layer", error: "This page could not be read." };
      }
      pages.push(record);
      await onPages?.([record], pdf.numPages);
    }
    return { pageCount: pdf.numPages, metadata, pages };
  } catch (error) {
    throwIfAborted(signal);
    throw describePdfError(error, pdfjs);
  } finally { await close(); }
}
