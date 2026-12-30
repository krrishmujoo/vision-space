// Copies PDF.js and Tesseract runtime files from node_modules into public/vendor so the app
// serves them itself. Without this, OCR would fetch its engine from a public CDN.
import { cp, mkdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = join(root, "public", "vendor");
const packageDir = (name) => dirname(require.resolve(`${name}/package.json`));
const language = process.env.VITE_KNOWLEDGE_OCR_LANGUAGE || "eng";

const pdfjs = packageDir("pdfjs-dist");
const tesseract = packageDir("tesseract.js");
// Resolve the core from tesseract.js itself so the two versions always match.
const core = dirname(createRequire(join(tesseract, "package.json")).resolve("tesseract.js-core/package.json"));

await rm(target, { recursive: true, force: true });
await mkdir(join(target, "tesseract", "core"), { recursive: true });
for (const folder of ["cmaps", "standard_fonts", "wasm", "iccs"]) await cp(join(pdfjs, folder), join(target, "pdfjs", folder), { recursive: true });
await cp(join(tesseract, "dist", "worker.min.js"), join(target, "tesseract", "worker.min.js"));
for (const variant of ["", "-simd", "-relaxedsimd"]) {
  await cp(join(core, `tesseract-core${variant}-lstm.wasm.js`), join(target, "tesseract", "core", `tesseract-core${variant}-lstm.wasm.js`));
}
for (const code of language.split("+")) {
  let data;
  try { data = join(packageDir(`@tesseract.js-data/${code}`), "4.0.0_best_int", `${code}.traineddata.gz`); } catch {
    throw new Error(`OCR language "${code}" is not installed. Run: npm install @tesseract.js-data/${code}`);
  }
  await cp(data, join(target, "tesseract", "lang", `${code}.traineddata.gz`));
}
process.stdout.write("Local PDF and OCR files are ready in public/vendor.\n");
