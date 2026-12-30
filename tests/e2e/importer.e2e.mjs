// Drives the real app in Chromium: real PDF.js worker, real local OCR, real IndexedDB and the
// real bridge. Only Ollama is scripted, unless E2E_OLLAMA_URL points at a running one.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { chromium } from "playwright";
import { createServer as createViteServer } from "vite";
import { INSTANCE } from "../../instance.config.js";
import { createBridge } from "../../server/local-ai.mjs";
import { answer, sectionFrom } from "../helpers/fakeModel.mjs";
import { makePdf } from "../helpers/makePdf.mjs";

const shots = process.env.E2E_SCREENSHOTS;
if (shots) await mkdir(shots, { recursive: true });
let modelOnline = true;
let lastChat = null;
const fakeOllama = createHttpServer(async (request, response) => {
  if (!modelOnline) { request.socket.destroy(); return; }
  if (request.url === "/api/tags") { response.end(JSON.stringify({ models: [{ name: "qwen3:1.7b" }] })); return; }
  let body = "";
  for await (const part of request) body += part;
  const payload = JSON.parse(body);
  await new Promise((resolve) => setTimeout(resolve, 150));
  if (payload.format) { response.end(JSON.stringify({ message: { content: answer(sectionFrom(payload.messages)) }, done_reason: "stop" })); return; }
  lastChat = payload.messages;
  const records = payload.messages.at(-1).content.split("\n").filter((line) => line.startsWith('{"ref"')).map((line) => JSON.parse(line));
  const content = records.length ? records.map((record) => `${record.content} [${record.ref}]`).join("\n") : "I have no approved record of that.";
  response.end(JSON.stringify({ message: { content } }));
});
await new Promise((resolve) => fakeOllama.listen(0, "127.0.0.1", resolve));
const bridge = createBridge({ ollamaUrl: `http://127.0.0.1:${fakeOllama.address().port}` });
await new Promise((resolve, reject) => bridge.once("error", reject).listen(INSTANCE.bridgePort, "127.0.0.1", resolve));
const vite = await createViteServer({ server: { host: "127.0.0.1" }, logLevel: "error" });
await vite.listen();

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const external = new Set();
const problems = [];
context.on("request", (request) => { const url = new URL(request.url()); if (url.protocol.startsWith("http") && !["127.0.0.1", "localhost"].includes(url.hostname)) external.add(url.hostname); });
await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
const page = await context.newPage();
page.on("pageerror", (error) => problems.push(error.message));
page.on("console", (message) => { if (message.type() === "error" && !/ERR_FAILED|Failed to load resource/.test(message.text())) problems.push(message.text()); });
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }); };
const step = (name) => process.stdout.write(`  ✓ ${name}\n`);
const pdf = (name, pages) => ({ name, mimeType: "application/pdf", buffer: makePdf(pages) });
const row = (name) => page.locator(".kn-document", { has: page.getByRole("heading", { name, exact: true }) });
const waitStatus = (name, status, timeout = 60000) => page.locator(`.kn-document[data-status="${status}"]`, { has: page.getByRole("heading", { name, exact: true }) }).waitFor({ timeout });
const tab = (name) => page.locator(".kn-tabs button", { hasText: name }).click();
const upload = (files) => page.getByLabel("Choose PDF files").setInputFiles(files);
const factCard = (text) => page.locator(".kn-fact", { hasText: text });

try {
  await page.goto(`http://127.0.0.1:${INSTANCE.appPort}/`);
  // Existing workspace data must survive the upgrade.
  await page.evaluate(() => { const saved = JSON.parse(localStorage.getItem("vision-space-public-v01")); delete saved.profile; saved.memories = [{ id: "legacy", title: "Legacy memory", body: "Saved before the importer.", type: "Reflection", createdAt: "2025-01-01T00:00:00Z" }]; localStorage.setItem("vision-space-public-v01", JSON.stringify(saved)); });
  await page.reload();
  await page.locator(".side-nav").getByRole("button", { name: "Archive" }).click();
  await page.getByText("Legacy memory").waitFor();
  step("existing saved data still loads");

  await page.locator(".side-nav").getByRole("button", { name: "Knowledge" }).click();
  const cv = pdf("synthetic-cv.pdf", [
    { lines: ["Synthetic Person", "Works as a data analyst at Example Labs.", "Enjoys playing the piano at weekends."] },
    { lines: ["Awarded the Example Prize for analysis in 2021.", "I hope to publish a novel about the sea.", "Password: synthetic-hunter2"] }
  ]);
  await upload([cv, { name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") }]);
  await waitStatus("synthetic-cv.pdf", "ready");
  await page.getByText("This is not a PDF file").waitFor();
  assert.match(await row("synthetic-cv.pdf").innerText(), /2 pages/);
  await upload([{ ...cv, name: "same-content.pdf" }]);
  await page.getByText(/Already imported as/).waitFor();
  await shot("1-documents");
  step("imports a PDF, rejects a fake one and detects a duplicate");

  await row("synthetic-cv.pdf").getByRole("button", { name: "Review facts" }).click();
  await page.getByRole("heading", { name: "synthetic-cv.pdf" }).waitFor();
  assert.equal(await page.locator(".kn-fact").count(), 5);
  await shot("2-review");
  await factCard("Awarded the Example Prize").getByRole("button", { name: "See in context" }).click();
  assert.match(await page.locator(".kn-page mark").innerText(), /Awarded the Example Prize/);
  await shot("3-source");
  await page.keyboard.press("Escape");
  step("shows facts with their source highlighted in context");

  const secret = factCard("password or credential");
  assert.ok(!(await secret.innerText()).includes("hunter2"));
  assert.ok(await secret.getByRole("button", { name: "Approve" }).isDisabled());
  await secret.getByRole("button", { name: "Reject" }).click();
  await secret.waitFor({ state: "detached" });
  await factCard("Works as a data analyst").getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("What should be remembered").fill("Works as a senior data analyst at Example Labs.");
  await page.getByRole("button", { name: "Save changes" }).click();
  await factCard("senior data analyst").getByRole("button", { name: "Approve" }).click();
  await factCard("senior data analyst").waitFor({ state: "detached" });
  await factCard("piano").getByRole("button", { name: "Reject" }).click();
  await factCard("piano").waitFor({ state: "detached" });
  await page.getByLabel("Search extracted information").fill("prize");
  assert.equal(await page.locator(".kn-fact").count(), 1);
  await page.getByLabel("Search extracted information").fill("");
  await page.getByText(/Select all 2/).click();
  await page.getByRole("button", { name: "Approve selected" }).click();
  await page.getByText("Nothing waiting for review.").waitFor();
  step("hides secrets, and supports edit, reject, search and bulk approval");

  await page.reload();
  await tab("Knowledge base");
  await page.getByText("senior data analyst").waitFor();
  assert.equal(await page.locator(".kn-memory").count(), 3);
  await shot("4-knowledge");
  step("approved knowledge survives a reload");

  await page.locator(".companion-trigger").click();
  await page.locator(".assistant-composer textarea").fill("What have I achieved professionally?");
  await page.getByRole("button", { name: "Send" }).click();
  const reply = page.locator(".assistant-message.assistant").last();
  await reply.waitFor();
  const text = await reply.innerText();
  assert.match(text, /Example Prize/);
  assert.match(text, /synthetic-cv\.pdf, p\. 2/);
  const prompt = JSON.stringify(lastChat);
  assert.ok(prompt.includes("senior data analyst"));
  assert.ok(!prompt.includes("piano") && !prompt.includes("hunter2"), "rejected facts must never reach the model");
  if (prompt.includes("novel")) assert.match(prompt, /NOT achieved/);
  await shot("5-companion");
  await page.getByRole("button", { name: "Close companion" }).click();
  step("the companion answers from approved facts and names the source");

  await page.locator(".side-nav").getByRole("button", { name: "My profile" }).click();
  await page.locator("#profile-career").fill("Words I wrote myself.");
  const career = page.locator(".profile-field", { has: page.locator("#profile-career") });
  await career.locator("summary").click();
  await career.getByRole("listitem").filter({ hasText: "senior data analyst" }).getByRole("button", { name: "Add" }).click();
  assert.equal(await page.locator("#profile-career").inputValue(), "Words I wrote myself.\nWorks as a senior data analyst at Example Labs.");
  await page.getByRole("button", { name: "Save profile" }).click();
  await shot("6-profile");
  step("approved facts can be added to the profile without replacing it");

  await page.locator(".side-nav").getByRole("button", { name: "Knowledge" }).click();
  const jpeg = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1240; canvas.height = 1754;
    const drawing = canvas.getContext("2d");
    drawing.fillStyle = "white"; drawing.fillRect(0, 0, 1240, 1754);
    drawing.fillStyle = "black"; drawing.font = "38px Arial";
    ["Synthetic scanned letter", "Studied mathematics at Example University.", "Works as a data analyst at Example Labs."].forEach((line, index) => drawing.fillText(line, 100, 200 + index * 90));
    return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
  }), "base64");
  await upload([pdf("scan.pdf", [{ jpeg, width: 1240, height: 1754 }]), pdf("blank.pdf", [{}])]);
  await waitStatus("scan.pdf", "needs-ocr");
  await waitStatus("blank.pdf", "no-text");
  await shot("7-ocr-needed");
  await row("scan.pdf").getByRole("button", { name: "Read with OCR" }).click();
  await waitStatus("scan.pdf", "ready", 120000);
  await row("scan.pdf").getByRole("button", { name: "Review facts" }).click();
  await factCard("Studied mathematics at Example University").getByText("Read from a scanned page").waitFor();
  step("a scanned PDF is read by real OCR running locally");

  const repeat = factCard("Works as a data analyst at Example Labs");
  await repeat.getByText("Already in your knowledge base").waitFor();
  await shot("8-duplicate");
  await repeat.getByRole("button", { name: "Add as another source" }).click();
  await repeat.waitFor({ state: "detached" });
  step("a repeated fact is offered as another source");

  await tab("Documents");
  await row("synthetic-cv.pdf").getByRole("button", { name: /^Delete/ }).click();
  await page.getByText(/2 memories came only from this document/).waitFor();
  await page.getByText(/1 memory is also supported by another document/).waitFor();
  await page.locator(".kn-impact label", { hasText: "Example Prize" }).click();
  await shot("9-delete");
  await page.getByRole("button", { name: "Delete document and 1 memory" }).click();
  await row("synthetic-cv.pdf").waitFor({ state: "detached" });
  await tab("Knowledge base");
  const kept = page.locator(".kn-memory");
  await page.locator(".kn-memory", { hasText: "senior data analyst" }).getByText("scan.pdf, page 1").waitFor();
  assert.equal(await kept.count(), 2);
  await page.getByText(/document deleted/).waitFor();
  step("deleting a source keeps memories other documents support");

  modelOnline = false;
  await tab("Documents");
  await upload([pdf("offline.pdf", [{ lines: ["Built a synthetic weather station in 2020."] }])]);
  await waitStatus("offline.pdf", "waiting-ai");
  modelOnline = true;
  await row("offline.pdf").getByRole("button", { name: "Retry" }).click();
  await waitStatus("offline.pdf", "ready");
  step("work waits when the AI is offline and finishes on retry");

  await page.locator(".top-actions [title=Appearance]").click();
  await row("offline.pdf").getByRole("button", { name: "Review facts" }).click();
  await shot("10-dark-review");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    for (const name of ["Documents", "Review", "Knowledge base"]) {
      await tab(name);
      await page.waitForTimeout(100);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(overflow <= 0, `${name} overflows by ${overflow}px at ${width}px`);
      await shot(`11-mobile-${width}-${name.split(" ")[0]}`);
    }
  }
  step("fits narrow screens");

  assert.deepEqual([...external].filter((host) => !/^fonts\./.test(host)), [], "no document processing may leave this device");
  assert.deepEqual(problems, []);
  step("no external requests and no page errors");
} catch (error) {
  await page.screenshot({ path: process.env.E2E_FAILURE_SHOT || "/tmp/vision-space-e2e-failure.png" }).catch(() => {});
  process.stderr.write(`Page problems: ${problems.join("\n")}\n`);
  throw error;
} finally {
  await browser.close();
  await vite.close();
  bridge.close(); bridge.closeAllConnections();
  fakeOllama.close(); fakeOllama.closeAllConnections();
}
process.stdout.write("End-to-end checks passed.\n");
