import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildApp } from "../src/server/app";
import { attachStatic } from "../src/server/static";
import { SqliteStore } from "../src/store/sqlite";
import { MockProvider } from "../src/rail/provider";

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "webdist-"));
  writeFileSync(join(dir, "index.html"), "<!doctype html><div id=root>SPA</div>");
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

async function mk() {
  const app = buildApp({ store: new SqliteStore(":memory:"), provider: new MockProvider(), publicBaseUrl: "https://x" });
  await attachStatic(app, dir);
  await app.ready();
  return app;
}

describe("static serve + SPA fallback + leak-proof /i/*", () => {
  it("serves the SPA shell for / and /i/:token; leak-proof headers on /i/*, no data in the shell", async () => {
    const app = await mk();
    const home = await app.inject({ method: "GET", url: "/" });
    expect(home.statusCode).toBe(200);
    expect(home.payload).toContain("SPA");

    const payer = await app.inject({ method: "GET", url: "/i/TOKEN123" });
    expect(payer.statusCode).toBe(200);
    expect(payer.payload).toContain("SPA");
    expect(payer.headers["cache-control"]).toBe("no-store");
    expect(payer.headers["x-robots-tag"]).toContain("noindex");
    expect(payer.payload).not.toContain("TOKEN123"); // the shell carries no data
    await app.close();
  });

  it("API routes are not shadowed by the SPA fallback", async () => {
    const app = await mk();
    expect((await app.inject({ method: "POST", url: "/parse", payload: { text: "" } })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/healthz" })).json().status).toBe("ok");
    const unknownApi = await app.inject({ method: "GET", url: "/v1/nope" });
    expect(unknownApi.statusCode).toBe(404);
    expect(unknownApi.json()).toEqual({ object: "not_found" });
    await app.close();
  });
});
