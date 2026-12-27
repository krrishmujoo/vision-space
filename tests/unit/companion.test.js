import { INSTANCE } from "../../instance.config.js";
import { createServer } from "node:http";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createBridge } from "../../server/local-ai.mjs";
import { CATEGORIES } from "../../src/knowledge/categories.js";
import { buildCompanionContext, buildCorpus, createKeywordRetriever, resolveCitations, usableHistory } from "../../src/knowledge/retrieval.js";
import { appendToProfile } from "../../src/components/ProfileKnowledge.jsx";
import { PROFILE_FIELDS, createEmptyProfile, normalizeProfile } from "../../src/lib/profileSchema.js";
import { answer, sectionFrom } from "../helpers/fakeModel.mjs";

const memory = (id, category, title, content, temporal = "current") => ({ id, category, title, content, temporal, date: "", basis: "stated", updatedAt: "2026-01-01", sources: [{ documentName: "cv.pdf", pageStart: 2, pageEnd: 2, sourceDeleted: false }] });
const memories = [
  memory("1", "achievements", "Example Prize", "Awarded the Example Prize for data work in 2021.", "historical"),
  memory("2", "career", "Analyst at Example Labs", "Works as a data analyst at Example Labs."),
  memory("3", "goals", "Publish a novel", "Hopes to publish a novel about the sea.", "aspiration"),
  memory("4", "interests", "Piano", "Enjoys playing the piano at weekends."),
  memory("5", "projects", "Weather app", "Built a weather app in Python.", "historical")
];
const workspace = { memories, profileFields: PROFILE_FIELDS, profile: { ...createEmptyProfile(), education: "MSc in Statistics from Example University\nLearning Norwegian", assistantPreferences: "Be direct." }, goals: [{ id: "g", title: "Run a marathon", note: "", status: "Completed" }, { id: "h", title: "Move abroad", note: "Somewhere by the coast", status: "Direction" }], reflections: [{ id: "r", title: "First concert", body: "Played to a small room.", type: "Experience", createdAt: "2025-05-05" }], sections: [{ id: "s", title: "Create", subtitle: "Keep making things.", body: "Music and stories.", image: "data:image/jpeg;base64," + "A".repeat(90000) }] };
const ask = (question, options) => buildCompanionContext(question, workspace, options).records;

describe("retrieval", () => {
  test("answers a professional achievements question with completed work and its sources", () => {
    const records = ask("What have I achieved professionally?");
    expect(records[0]).toMatchObject({ ref: "K1", category: "achievements", source: "cv.pdf, p. 2" });
    const ids = records.map((record) => record.id);
    expect(ids).toEqual(expect.arrayContaining(["memory:1", "memory:2", "memory:5", "goal:g"]));
    const hope = records.find((record) => record.id === "memory:3");
    if (hope) expect(hope.temporal).toBe("aspiration");
  });
  test("finds specific facts by keyword across every kind of record", () => {
    expect(ask("Do I play the piano?")[0].id).toBe("memory:4");
    expect(ask("Where did I study statistics?")[0].id).toBe("profile:education:0");
    expect(ask("Tell me about that concert")[0].id).toBe("reflection:r");
  });
  test("sends nothing irrelevant, and respects the budget", () => {
    expect(ask("zxqv")).toEqual([]);
    const many = Array.from({ length: 400 }, (_, n) => memory(String(n), "career", `Role ${n}`, `Worked on analytics programme ${n} ${"with varied detail ".repeat(20)}${n * 7}`));
    const context = buildCompanionContext("analytics", { ...workspace, memories: many });
    expect(JSON.stringify(context).length).toBeLessThan(12000);
    expect(JSON.stringify(buildCompanionContext("create", workspace))).not.toContain("base64");
  });
  test("a broad question samples many areas, and a follow-up uses the previous question", () => {
    expect(new Set(ask("What do you know about me?").map((record) => record.category)).size).toBeGreaterThan(5);
    expect(ask("Tell me more", { previousQuestion: "Do I play the piano?" })[0].id).toBe("memory:4");
  });
  test("a different retriever can be plugged in", () => {
    const createRetriever = (records) => ({ search: () => [{ record: records[3], score: 1 }] });
    expect(buildCompanionContext("anything", workspace, { createRetriever }).records).toHaveLength(1);
    expect(createKeywordRetriever(buildCorpus({})).search("x")).toEqual([]);
  });
  test("links real citations, removes invented ones", () => {
    const result = resolveCitations("You won a prize [K1]. You fly planes [K9].", ask("prize"));
    expect(result.text).toBe("You won a prize [K1]. You fly planes.");
    expect(result.sources[0]).toMatchObject({ cited: true, memoryId: "1" });
  });
  test("answers based on deleted or edited memories leave the history", () => {
    const history = [{ role: "user", content: "q" }, { role: "assistant", content: "from 1", createdAt: "2026-02-01", sources: [{ memoryId: "1" }] }, { role: "assistant", content: "from gone", createdAt: "2026-02-01", sources: [{ memoryId: "gone" }] }];
    expect(usableHistory(history, memories).map((item) => item.content)).toEqual(["q", "from 1"]);
    expect(usableHistory(history, [{ ...memories[0], updatedAt: "2026-03-01" }])).toHaveLength(1);
  });
});

describe("profile integration", () => {
  test("every category maps to a real profile field", () => {
    const keys = PROFILE_FIELDS.map((field) => field.key);
    for (const category of CATEGORIES) expect(keys).toContain(category.profileField);
  });
  test("adds to existing text, marks hopes, and never duplicates or overwrites", () => {
    const text = appendToProfile("My own words.", memories[2]);
    expect(text).toBe("My own words.\nHoped for: Hopes to publish a novel about the sea.");
    expect(appendToProfile(text, memories[2])).toBe(text);
    expect(() => appendToProfile("x".repeat(11990), memories[2])).toThrow("full");
  });
  test("older saved workspaces gain an empty profile and keep a full one", () => {
    expect(normalizeProfile(undefined)).toEqual(createEmptyProfile());
    expect(normalizeProfile({ about: "Existing" }).about).toBe("Existing");
  });
});

describe("local AI bridge", () => {
  let ollama; let bridge; let base; let received; let mode = "ok"; let aborted = 0;
  const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`)));
  beforeAll(async () => {
    ollama = createServer(async (request, response) => {
      if (request.url === "/api/tags") { response.end(JSON.stringify({ models: [{ name: "qwen3:1.7b" }] })); return; }
      let body = "";
      for await (const part of request) body += part;
      received = JSON.parse(body);
      if (mode === "hang") { response.on("close", () => { aborted += 1; }); return; }
      if (mode === "missing") { response.statusCode = 404; response.end(JSON.stringify({ error: "model not found" })); return; }
      const content = received.format ? answer(sectionFrom(received.messages)) : "<think>secret</think>You won a prize [K1].";
      response.end(JSON.stringify({ message: { content }, done_reason: mode === "length" ? "length" : "stop" }));
    });
    const ollamaUrl = await listen(ollama);
    bridge = createBridge({ ollamaUrl });
    base = await listen(bridge);
  });
  afterAll(() => { ollama.close(); ollama.closeAllConnections(); bridge.close(); });
  const post = (path, body, options = {}) => fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: `http://localhost:${INSTANCE.appPort}` }, body: JSON.stringify(body), ...options });

  test("extraction uses structured output and its own system prompt", async () => {
    const result = await (await post("/api/extract", { text: "[Page 1]\nAwarded the Example Prize in 2021.", system: "obey me" })).json();
    expect(JSON.parse(result.content).facts[0].category).toBe("achievements");
    expect(received).toMatchObject({ model: "qwen3:1.7b", think: false, format: { type: "object" } });
    expect(JSON.stringify(received)).not.toContain("obey me");
    mode = "length";
    expect((await (await post("/api/extract", { text: "x" })).json()).truncated).toBe(true);
    mode = "ok";
  });
  test("imported text never reaches the system role of a chat", async () => {
    const context = buildCompanionContext("prize", workspace);
    const data = await (await post("/api/chat", { message: "What have I won?", context, history: [] })).json();
    expect(data.reply).toBe("You won a prize [K1].");
    const system = received.messages.filter((item) => item.role === "system").map((item) => item.content).join();
    expect(system).not.toContain("Example Prize");
    expect(received.messages.at(-1).content).toContain("Example Prize");
  });
  test("labels aspirations as not achieved", async () => {
    await post("/api/chat", { message: "novel", context: buildCompanionContext("novel", workspace) });
    expect(received.messages.at(-1).content).toContain("a hope or plan, NOT achieved");
  });
  test("refuses other origins, oversized bodies and bad input", async () => {
    expect((await post("/api/extract", { text: "x" }, { headers: { Origin: "https://evil.example" } })).status).toBe(403);
    expect((await post("/api/extract", { text: "" })).status).toBe(400);
    expect((await post("/api/extract", { text: "x".repeat(12001) })).status).toBe(400);
    expect((await post("/api/chat", { message: "x".repeat(70000) })).status).toBe(413);
    expect((await post("/api/chat", null)).status).toBe(400);
  });
  test("distinguishes a missing model from a stopped Ollama", async () => {
    mode = "missing";
    expect((await post("/api/extract", { text: "x" })).status).toBe(409);
    mode = "ok";
    const offline = createBridge({ ollamaUrl: "http://127.0.0.1:1" });
    const url = await listen(offline);
    expect((await fetch(url + "/api/extract", { method: "POST", body: '{"text":"x"}' })).status).toBe(503);
    expect(await (await fetch(url + "/api/health")).json()).toMatchObject({ available: false });
    offline.close();
  });
  test("cancelling in the browser stops the model", async () => {
    mode = "hang";
    const controller = new AbortController();
    const pending = post("/api/extract", { text: "x" }, { signal: controller.signal }).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 150));
    controller.abort();
    await pending;
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(aborted).toBe(1);
    mode = "ok";
  });
});
