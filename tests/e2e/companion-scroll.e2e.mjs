// Verifies the conversation drawer, including long histories, on desktop and mobile.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";
import { INSTANCE } from "../../instance.config.js";

const vite = await createServer({ server: { host: "127.0.0.1" }, logLevel: "error" });
await vite.listen();
let browser;
try {
  browser = await chromium.launch();
  const context = await browser.newContext();
  await context.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
  await context.route("**/api/health", route => route.fulfill({
    contentType: "application/json", body: JSON.stringify({ available: true, modelInstalled: true, model: "qwen3:1.7b" })
  }));
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${INSTANCE.appPort}/`);
  await page.evaluate(() => {
    const messages = Array.from({ length: 24 }, (_, index) => ({
      id: String(index), role: index % 2 ? "assistant" : "user",
      content: `Message ${index + 1}. ` + "A longer synthetic conversation to exercise the scrollable chat. ".repeat(12) +
        (index === 4 ? "https://example.invalid/" + "x".repeat(250) : "")
    }));
    localStorage.setItem("vision-space-local-companion-v1", JSON.stringify(messages));
  });
  for (const [width, height] of [[1280, 800], [390, 667], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await page.reload();
    await page.locator(".companion-trigger").click();
    const thread = page.locator(".companion-thread");
    await thread.waitFor();
    await page.locator(".assistant-composer").waitFor();
    const initial = await thread.evaluate(el => ({
      height: el.clientHeight, scrollHeight: el.scrollHeight, top: el.scrollTop,
      drawerBottom: el.closest(".companion-panel").getBoundingClientRect().bottom,
      composerBottom: document.querySelector(".assistant-composer").getBoundingClientRect().bottom,
      scrollWidth: el.scrollWidth, clientWidth: el.clientWidth
    }));
    console.log(`${width} × ${height}:`, initial);
    assert.ok(initial.scrollHeight > initial.height && initial.height > 0, "thread has its own scrollable area");
    assert.ok(initial.drawerBottom <= height + 1, "drawer stays within the viewport");
    assert.ok(initial.composerBottom <= height + 1, "composer remains visible");
    assert.ok(initial.scrollWidth <= initial.clientWidth + 1, "long text must wrap without horizontal overflow");
    assert.ok(initial.top > 0, "opens at newest message");
    const mainScroll = await page.evaluate(() => window.scrollY);
    await thread.hover();
    await page.mouse.wheel(0, -1600);
    await page.waitForTimeout(300);
    assert.ok(await thread.evaluate(el => el.scrollTop) < initial.top, "mouse wheel scrolls conversation upward");
    assert.equal(await page.evaluate(() => window.scrollY), mainScroll, "main page must not scroll instead");
    await thread.evaluate(el => { el.scrollTop = 0; });
    assert.ok(await thread.evaluate(el => el.scrollTop) === 0, "oldest messages reachable");
    await page.mouse.wheel(0, -800);
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.scrollY), mainScroll, "scroll at the drawer edge must not move the background");
    await thread.focus();
    await page.keyboard.press("End");
    await page.waitForFunction(() => {
      const el = document.querySelector(".companion-thread");
      return el && el.scrollTop > 0;
    }, { }, { timeout: 5000 });
    assert.ok(await thread.evaluate(el => el.scrollTop) > 0, "keyboard scrolling reaches recent messages");
    await page.getByRole("button", { name: "Close companion" }).click();
  }
} finally {
  await browser?.close();
  await vite.close();
}
console.log("Companion scrolling passed.");
