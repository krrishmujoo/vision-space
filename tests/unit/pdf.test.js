import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { KNOWLEDGE_LIMITS } from "../../src/knowledge/config.js";
import { extractPdf, hashFile, validatePdf } from "../../src/knowledge/pdf.js";
import { judgeOcr, runOcr } from "../../src/knowledge/ocr.js";
import { pdfFile } from "../helpers/makePdf.mjs";

const assetBase = new URL("../../node_modules/", import.meta.url).pathname;
const extract = (file, options = {}) => extractPdf(file, { assetBase, ...options });
const JPEG = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z", "base64");

test("extracts a text PDF with its metadata", async () => {
  const result = await extract(pdfFile([{ lines: ["Synthetic Person", "Works as a data analyst at Example Labs."] }], "cv.pdf", { title: "Synthetic CV" }));
  expect(result.pageCount).toBe(1);
  expect(result.metadata.title).toBe("Synthetic CV");
  expect(result.pages[0]).toMatchObject({ page: 1, status: "text", method: "text-layer" });
  expect(result.pages[0].text).toBe("Synthetic Person\nWorks as a data analyst at Example Labs.");
});

test("keeps page numbers and reports progress page by page", async () => {
  const seen = [];
  const { pages } = await extract(pdfFile([1, 2, 3].map((n) => ({ lines: [`This is the content of page number ${n}.`] }))), { onPages: ([page], total) => seen.push([page.page, total]) });
  expect(seen).toEqual([[1, 3], [2, 3], [3, 3]]);
  expect(pages[1].text).toContain("page number 2");
});

test("distinguishes blank, scanned and short text pages", async () => {
  const { pages } = await extract(pdfFile([{}, { jpeg: JPEG, width: 1, height: 1 }, { lines: ["Thank you"] }]));
  expect(pages.map((page) => page.status)).toEqual(["blank", "scanned", "text"]);
});

test("rejects empty files, disguised files and oversized files", async () => {
  await expect(validatePdf(new File([], "empty.pdf"))).rejects.toMatchObject({ code: "EMPTY_FILE" });
  await expect(validatePdf(new File(["<html>not a pdf</html>"], "fake.pdf", { type: "application/pdf" }))).rejects.toMatchObject({ code: "NOT_A_PDF" });
  await expect(validatePdf(pdfFile([{}]), { ...KNOWLEDGE_LIMITS, maxFileBytes: 10 })).rejects.toMatchObject({ code: "TOO_LARGE" });
});

test("reports encrypted and damaged PDFs clearly", async () => {
  const encrypted = new File([await readFile(new URL("../fixtures/encrypted-synthetic.pdf", import.meta.url))], "locked.pdf");
  await validatePdf(encrypted);
  await expect(extract(encrypted)).rejects.toMatchObject({ code: "ENCRYPTED" });
  await expect(extract(new File(["%PDF-1.7\nthis is damaged"], "bad.pdf"))).rejects.toMatchObject({ code: "MALFORMED" });
});

test("enforces the page limit and honours cancellation", async () => {
  const file = pdfFile(Array.from({ length: 4 }, () => ({ lines: ["A page with enough text to be read."] })));
  await expect(extract(file, { limits: { ...KNOWLEDGE_LIMITS, maxPages: 3 } })).rejects.toMatchObject({ code: "TOO_MANY_PAGES" });
  const controller = new AbortController();
  await expect(extract(file, { signal: controller.signal, onPages: () => controller.abort() })).rejects.toMatchObject({ name: "AbortError" });
});

test("hashes content rather than file names", async () => {
  const page = [{ lines: ["Same content in both of these files."] }];
  expect(await hashFile(pdfFile(page, "a.pdf"))).toBe(await hashFile(pdfFile(page, "b.pdf")));
  expect(await hashFile(pdfFile(page))).not.toBe(await hashFile(pdfFile([{ lines: ["Different"] }])));
});

const renderer = async () => ({ render: async () => ({ width: 1 }), close: async () => {} });

test("OCR never reports an unreadable page as read", async () => {
  expect(judgeOcr({ text: "Works as a designer at Example Studio", confidence: 91 }).status).toBe("ocr");
  expect(judgeOcr({ text: "~ | .", confidence: 90 })).toMatchObject({ status: "ocr-failed", text: "" });
  expect(judgeOcr({ text: "xq zz vv lorem garbled symbols everywhere", confidence: 20 })).toMatchObject({ status: "ocr-failed", text: "" });
  const engine = { recognize: async () => { throw new Error("engine crashed"); }, terminate() {} };
  const [page] = await runOcr(null, [4], { createRenderer: renderer, createEngine: async () => engine });
  expect(page).toMatchObject({ page: 4, status: "ocr-failed", text: "" });
});

test("OCR saves pages one at a time and can be cancelled mid-page", async () => {
  const controller = new AbortController();
  const saved = [];
  let terminated = 0;
  const engine = {
    recognize: () => (saved.length === 0 ? Promise.resolve({ text: "Readable text on the first scanned page", confidence: 90 }) : new Promise(() => setTimeout(() => controller.abort(), 5))),
    terminate() { terminated += 1; }
  };
  await expect(runOcr(null, [1, 2, 3], { signal: controller.signal, createRenderer: renderer, createEngine: async () => engine, onPage: (page) => saved.push(page.page) })).rejects.toMatchObject({ name: "AbortError" });
  expect(saved).toEqual([1]);
  expect(terminated).toBeGreaterThan(0);
});
