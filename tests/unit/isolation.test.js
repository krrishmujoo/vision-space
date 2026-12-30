import { describe, expect, test } from "vitest";
import { INSTANCE } from "../../instance.config.js";
import { resolveAllowedOrigins, resolveBridgeUrl } from "../../src/lib/bridgeConfig.js";
import viteConfig from "../../vite.config.mjs";

describe("addresses that keep copies apart", () => {
  test("the dev and preview servers never move to another port", () => {
    const config = viteConfig({ mode: "test" });
    expect(config.server).toEqual({ port: INSTANCE.appPort, strictPort: true });
    expect(config.preview).toEqual({ port: INSTANCE.previewPort, strictPort: true });
  });
  test("the bridge address defaults to this copy and can be overridden", () => {
    expect(resolveBridgeUrl()).toBe(`http://127.0.0.1:${INSTANCE.bridgePort}`);
    expect(resolveBridgeUrl(" http://localhost:4999/ ")).toBe("http://localhost:4999");
  });
  test("document text cannot be pointed at another computer", () => {
    for (const value of ["https://example.com", "http://192.168.1.5:4174", "http://127.0.0.1.example.com", "file:///tmp", "nonsense"]) expect(() => resolveBridgeUrl(value)).toThrow(/VITE_AI_BRIDGE_URL/);
  });
  test("only this copy's app is allowed by default", () => {
    expect([...resolveAllowedOrigins("")]).toEqual([`http://localhost:${INSTANCE.appPort}`, `http://127.0.0.1:${INSTANCE.appPort}`]);
  });
  test("a custom list replaces the default and must be exact", () => {
    expect([...resolveAllowedOrigins("http://localhost:6001, http://127.0.0.1:6001/")]).toEqual(["http://localhost:6001", "http://127.0.0.1:6001"]);
    for (const value of ["*", "null", "http://*:5173", "http://*.example.com", "localhost:5173", "http://localhost:5173/path"]) expect(() => resolveAllowedOrigins(value)).toThrow(/VISION_AI_ORIGINS/);
  });
});
