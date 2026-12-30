// Runs two copies of Vision Space together, with their real commands and in one browser profile,
// and proves that neither can see the other's data: npm run test:isolation -- ../other-checkout
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { answer, sectionFrom } from "../helpers/fakeModel.mjs";
import { makePdf } from "../helpers/makePdf.mjs";

const peer = process.argv[2] || process.env.VISION_SPACE_PEER;
if (!peer) {
  process.stderr.write("Give the path of the other checkout: npm run test:isolation -- ../other-checkout\n");
  process.exit(2);
}
const step = (name) => process.stdout.write(`  ✓ ${name}\n`);
const running = [];

function npm(root, script, env = {}) {
  // Its own process group, so that stopping it also stops the server npm started.
  const child = spawn("npm", ["run", script], { cwd: root, env: { ...process.env, VITE_AI_BRIDGE_URL: "", VISION_AI_ORIGINS: "", VISION_AI_PORT: "", ...env }, detached: true });
  const task = { child, output: "", exited: null };
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => { task.output += data; });
  child.on("exit", (code) => { task.exited = code; });
  running.push(task);
  return task;
}
async function until(check, what, timeout = 60000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

async function describeCopy(root) {
  const { INSTANCE } = await import(pathToFileURL(join(root, "instance.config.js")).href);
  const tag = INSTANCE.id.replace(/[^a-z]/gi, "");
  const copy = { ...INSTANCE, root, app: `http://localhost:${INSTANCE.appPort}`, bridge: `http://127.0.0.1:${INSTANCE.bridgePort}`, prompts: [] };
  // One unmistakable word for each kind of data.
  copy.markers = Object.fromEntries(["profile", "reflection", "media", "document", "question"].map((kind) => [kind, `${tag}${kind}7391`]));
  copy.ollama = createServer(async (request, response) => {
    if (request.url === "/api/tags") { response.end(JSON.stringify({ models: [{ name: "qwen3:1.7b" }] })); return; }
    let body = "";
    for await (const part of request) body += part;
    copy.prompts.push(body);
    const payload = JSON.parse(body);
    if (payload.format) { response.end(JSON.stringify({ message: { content: answer(sectionFrom(payload.messages)) }, done_reason: "stop" })); return; }
    const records = payload.messages.at(-1).content.split("\n").filter((line) => line.startsWith('{"ref"')).map((line) => JSON.parse(line));
    response.end(JSON.stringify({ message: { content: records.map((record) => `${record.content} [${record.ref}]`).join("\n") || "I have no approved record of that." } }));
  });
  await new Promise((done) => copy.ollama.listen(0, "127.0.0.1", done));
  copy.ollamaUrl = `http://127.0.0.1:${copy.ollama.address().port}`;
  return copy;
}

// Everything a page can read from its own origin, as text, including the bytes of stored files.
const readAllStorage = (page) => page.evaluate(async () => {
  const wait = (request) => new Promise((done, fail) => { request.onsuccess = () => done(request.result); request.onerror = () => fail(request.error); });
  const plain = async (value) => {
    if (value instanceof Blob) return { file: value.name, text: await value.text() };
    if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return new TextDecoder("latin1").decode(value);
    if (Array.isArray(value)) return Promise.all(value.map(plain));
    if (value && typeof value === "object") return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await plain(item)])));
    return value;
  };
  const databases = {};
  for (const { name } of await indexedDB.databases()) {
    const db = await wait(indexedDB.open(name));
    databases[name] = {};
    for (const store of db.objectStoreNames) databases[name][store] = await plain(await wait(db.transaction(store).objectStore(store).getAll()));
    db.close();
  }
  return { cookies: document.cookie, local: { ...localStorage }, session: { ...sessionStorage }, caches: await caches.keys(), databases };
});
const found = (storage, markers) => Object.keys(markers).filter((kind) => JSON.stringify(storage).includes(markers[kind]));

const open = (page, name) => page.locator(".side-nav").getByRole("button", { name }).click();
async function ask(page, question) {
  await page.locator(".companion-trigger").click();
  await page.locator(".assistant-composer textarea").fill(question);
  const before = await page.locator(".assistant-message.assistant").count();
  await page.getByRole("button", { name: "Send" }).click();
  const reply = page.locator(".assistant-message.assistant").nth(before);
  await reply.waitFor();
  const text = await reply.innerText();
  await page.getByRole("button", { name: "Close companion" }).click();
  return text;
}

async function fill(page, { markers, id }) {
  await open(page, "My profile");
  await page.locator("#profile-career").fill(`Career note ${markers.profile}`);
  await page.getByRole("button", { name: "Save profile" }).click();
  await open(page, "Archive");
  await page.getByRole("button", { name: "Save a memory" }).first().click();
  await page.getByPlaceholder("Give this memory a title").fill(`Reflection ${markers.reflection}`);
  await page.getByRole("button", { name: "Save memory" }).click();
  await open(page, "Media studio");
  await page.locator('input[type="file"][accept*="image"]').first().setInputFiles({ name: `${markers.media}.png`, mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
  await page.locator(".media-card").waitFor();
  await open(page, "Knowledge");
  await page.getByLabel("Choose PDF files").setInputFiles({ name: `${id}-cv.pdf`, mimeType: "application/pdf", buffer: makePdf([{ lines: ["Synthetic Person", `Awarded the ${markers.document} Prize for analysis in 2021.`] }]) });
  await page.locator('.kn-document[data-status="ready"]').waitFor({ timeout: 60000 });
  await page.locator(".kn-tabs button", { hasText: "Review" }).click();
  await page.locator(".kn-fact", { hasText: markers.document }).getByRole("button", { name: "Approve" }).click();
  await page.getByText("Nothing waiting for review.").waitFor();
  assert.match(await ask(page, `Which prize did I win? ${markers.question}`), new RegExp(markers.document), `${id} must answer from its own document`);
}

async function assertUnseen(page, copy, other) {
  assert.deepEqual(found(await readAllStorage(page), other.markers), [], `${copy.id} storage holds ${other.id} data`);
  for (const tab of ["My profile", "Archive", "Media studio", "Knowledge"]) {
    await open(page, tab);
    await page.waitForTimeout(300);
    const screens = tab === "Knowledge" ? ["Documents", "Review", "Knowledge base"] : [""];
    for (const screen of screens) {
      if (screen) { await page.locator(".kn-tabs button", { hasText: screen }).click(); await page.waitForTimeout(200); }
      const shown = await page.evaluate(() => document.body.innerText + [...document.querySelectorAll("input, textarea")].map((field) => field.value).join("\n"));
      assert.deepEqual(found(shown, other.markers), [], `${copy.id} shows ${other.id} data in ${tab} ${screen}`);
    }
  }
  const reply = await ask(page, "Which prize did I win?");
  assert.deepEqual(found(reply, other.markers), []);
  assert.deepEqual(found(copy.prompts, other.markers), [], `the ${copy.id} model received ${other.id} data`);
}

const here = await describeCopy(process.cwd());
const there = await describeCopy(resolve(peer));
let browser;
try {
  for (const copy of [here, there]) for (const port of [copy.appPort, copy.bridgePort]) {
    const taken = await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false);
    assert.ok(!taken, `Port ${port} is in use. Stop the running copy of Vision Space first.`);
  }
  for (const copy of [here, there]) {
    copy.dev = npm(copy.root, "dev");
    copy.ai = npm(copy.root, "ai:server", { OLLAMA_URL: copy.ollamaUrl, OLLAMA_MODEL: "qwen3:1.7b" });
  }
  for (const copy of [here, there]) {
    await until(() => fetch(copy.app).then((response) => response.ok, () => false), `${copy.id} app\n${copy.dev.output}`);
    await until(() => fetch(copy.bridge + "/api/health").then((response) => response.ok, () => false), `${copy.id} bridge\n${copy.ai.output}`);
  }
  step(`both copies run together (${[here, there].map((copy) => `${copy.id}: app ${copy.appPort}, bridge ${copy.bridgePort}`).join("; ")})`);

  for (const script of ["dev", "ai:server"]) {
    const second = npm(here.root, script);
    await until(() => second.exited !== null, `a second "${script}" to stop`);
    assert.notEqual(second.exited, 0);
    assert.match(second.output, /already in use/);
  }
  step("a second server stops with a clear message instead of moving to another port");

  for (const [copy, other] of [[here, there], [there, here]]) {
    for (const origin of [copy.app, copy.app.replace("localhost", "127.0.0.1")]) {
      const own = await fetch(copy.bridge + "/api/health", { headers: { Origin: origin } });
      assert.equal(own.status, 200);
      assert.equal(own.headers.get("access-control-allow-origin"), origin);
    }
    for (const origin of [other.app, other.app.replace("localhost", "127.0.0.1"), "https://example.com", "null"]) {
      for (const [path, method] of [["/api/health", "GET"], ["/api/chat", "POST"], ["/api/extract", "POST"], ["/api/chat", "OPTIONS"]]) {
        const refused = await fetch(copy.bridge + path, { method, headers: { Origin: origin, "Content-Type": "application/json" }, ...(method === "POST" ? { body: '{"message":"hi","text":"hi"}' } : {}) });
        assert.equal(refused.status, 403, `${copy.id} bridge accepted ${method} ${path} from ${origin}`);
        assert.equal(refused.headers.get("access-control-allow-origin"), null);
      }
    }
    assert.equal(copy.prompts.length, 0, "a refused request must not reach the model");
  }
  step("each bridge accepts its own app and refuses the other app and unknown sites");

  browser = await chromium.launch();
  // One context is one browser profile: both apps share it, as two tabs would.
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  const bridgesUsed = new Map([[here.app, new Set()], [there.app, new Set()]]);
  context.on("request", (request) => { const url = new URL(request.url()); if (url.pathname.startsWith("/api/")) bridgesUsed.get(new URL(request.frame().url()).origin)?.add(url.origin); });
  for (const copy of [here, there]) { copy.page = await context.newPage(); await copy.page.goto(copy.app); await copy.page.locator(".side-nav").waitFor(); }

  // Private first when there is one: that is the leak that matters most.
  const [first, second] = there.id === "private" ? [there, here] : [here, there];
  await fill(first.page, first);
  // Control: the scan must be able to find every kind of data, or finding none proves nothing.
  assert.deepEqual(found(await readAllStorage(first.page), first.markers), Object.keys(first.markers));
  step(`${first.id}: saved a profile, reflection, media file, imported PDF with an approved memory, and chat`);

  await second.page.reload();
  await assertUnseen(second.page, second, first);
  step(`${second.id}: none of it is in storage, on any screen, or sent to its companion`);

  await fill(second.page, second);
  assert.deepEqual(found(await readAllStorage(second.page), second.markers), Object.keys(second.markers));
  await first.page.reload();
  await assertUnseen(first.page, first, second);
  step(`the reverse holds: ${first.id} sees none of the data saved in ${second.id}`);

  for (const copy of [here, there]) assert.deepEqual([...bridgesUsed.get(copy.app)], [copy.bridge]);
  step("each app contacted only its own bridge");
  assert.deepEqual(await context.cookies(), [], "cookies ignore ports, so neither copy may use them");
  step("no cookies are set, which browsers would share between ports");

  await second.page.evaluate(async () => {
    localStorage.clear();
    for (const { name } of await indexedDB.databases()) await new Promise((done) => { indexedDB.deleteDatabase(name).onsuccess = done; });
  });
  await first.page.reload();
  assert.deepEqual(found(await readAllStorage(first.page), first.markers), Object.keys(first.markers));
  step(`erasing everything in ${second.id} leaves ${first.id} intact`);
} finally {
  await browser?.close();
  for (const { child, exited } of running) if (exited === null) { try { process.kill(-child.pid, "SIGTERM"); } catch {} }
  for (const copy of [here, there]) { copy.ollama.close(); copy.ollama.closeAllConnections(); }
}
process.stdout.write("Isolation checks passed.\n");
