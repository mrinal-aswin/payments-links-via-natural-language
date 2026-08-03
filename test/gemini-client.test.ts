import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { GeminiModelClient } from "../src/parser/gemini-client";

const ENDPOINT = "https://gemini.test";
const KEY = "test-key-abc123";

/** Build a stub fetch that returns a well-formed Gemini envelope wrapping `inner`. */
function okFetch(inner: object, capture?: { url?: string; init?: RequestInit }): typeof fetch {
  return async (url, init) => {
    if (capture) {
      capture.url = String(url);
      capture.init = init;
    }
    const outer = { candidates: [{ content: { parts: [{ text: JSON.stringify(inner) }] } }] };
    return new Response(JSON.stringify(outer), { status: 200, headers: { "content-type": "application/json" } });
  };
}

function client(fetchImpl: typeof fetch, timeoutMs = 8000): GeminiModelClient {
  return new GeminiModelClient({ apiKey: KEY, model: "gemini-2.5-flash", endpoint: ENDPOINT, fetchImpl, timeoutMs });
}

describe("GeminiModelClient — happy path + request shape", () => {
  it("returns the sanitized extraction from a well-formed response", async () => {
    const c = client(okFetch({ amountMinor: 50000, alias: "ranjit@upi", name: "Ranjith", purpose: "design" }));
    const r = await c.extract({ text: "collect from ranjith to ranjit@upi for design" });
    expect(r).toEqual({ amountMinor: 50000, alias: "ranjit@upi", name: "Ranjith", purpose: "design" });
    expect(c.lastError()).toBeNull(); // a healthy call leaves no error
  });

  it("hits the native generateContent endpoint and carries the key in the HEADER, never the URL", async () => {
    const cap: { url?: string; init?: RequestInit } = {};
    const c = client(okFetch({ alias: "ranjit@upi" }, cap));
    await c.extract({ text: "hello" });

    expect(cap.url).toBe(`${ENDPOINT}/v1beta/models/gemini-2.5-flash:generateContent`);
    expect(cap.url).not.toContain(KEY); // rule #1: no secrets in the URL
    const headers = cap.init!.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe(KEY);

    const body = JSON.parse(cap.init!.body as string);
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.temperature).toBe(0);
    expect(body.generationConfig.responseSchema.type).toBe("OBJECT");
    expect(body.contents[0].parts[0].text).toBe("hello");
    expect(typeof body.systemInstruction.parts[0].text).toBe("string");
  });

  it("id() reflects the model", () => {
    expect(client(okFetch({})).id()).toBe("gemini:gemini-2.5-flash");
  });
});

describe("GeminiModelClient — fails SAFE (null) on every error path", () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {}); // silence + inspect the sanitized log
  });
  afterEach(() => warn.mockRestore());

  it("non-2xx -> null; logs + exposes a SANITIZED reason with the provider message, never the key/text", async () => {
    const c = client(async () => new Response('{"error":{"message":"API key not valid"}}', { status: 400 }));
    expect(await c.extract({ text: "secret intent" })).toBeNull();
    const logged = warn.mock.calls.flat().join(" ");
    expect(logged).toContain("http_400");
    expect(logged).toContain("API key not valid"); // provider message captured for diagnosis
    expect(logged).not.toContain(KEY);
    expect(logged).not.toContain("secret intent");
    expect(c.lastError()).toContain("http_400"); // exposed via /metrics
  });

  it("network throw -> null", async () => {
    const c = client(async () => {
      throw new Error("ECONNREFUSED");
    });
    expect(await c.extract({ text: "x" })).toBeNull();
  });

  it("timeout / abort during CONNECT -> null", async () => {
    const hanging: typeof fetch = (_url, init) =>
      new Promise<Response>((_res, rej) => {
        init?.signal?.addEventListener("abort", () => rej(new Error("AbortError")));
      });
    const c = client(hanging, 5); // 5ms budget -> aborts before resolving
    expect(await c.extract({ text: "x" })).toBeNull();
  });

  it("timeout during the BODY read -> null (abort stays armed across res.json())", async () => {
    // Headers arrive instantly (fetch resolves) but the body stalls. The timer must NOT be
    // cleared at fetch resolution — the abort has to fire during res.json() and yield null.
    const stalledBody: typeof fetch = async (_url, init) => {
      const signal = init?.signal;
      return {
        ok: true,
        json: () =>
          new Promise((_res, rej) => {
            signal?.addEventListener("abort", () => rej(new Error("AbortError")));
          }),
      } as unknown as Response;
    };
    const c = client(stalledBody, 5); // 5ms budget -> aborts the stalled body read
    expect(await c.extract({ text: "x" })).toBeNull();
  });

  it("body is not JSON -> null", async () => {
    const c = client(async () => new Response("<html>nope", { status: 200 }));
    expect(await c.extract({ text: "x" })).toBeNull();
  });

  it("no candidates/parts -> null", async () => {
    const c = client(async () => new Response(JSON.stringify({ foo: 1 }), { status: 200 }));
    expect(await c.extract({ text: "x" })).toBeNull();
  });

  it("inner text is not valid JSON -> null", async () => {
    const c = client(async () =>
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "not json{" }] } }] }), { status: 200 }),
    );
    expect(await c.extract({ text: "x" })).toBeNull();
  });
});

describe("GeminiModelClient — sanitizes untrusted model output", () => {
  it("drops wrong-typed / out-of-range fields, keeps + trims valid ones", async () => {
    const c = client(
      okFetch({
        amountMinor: "50000", // string -> dropped
        currency: null, // null -> dropped
        alias: "  ranjit@upi  ", // trimmed
        name: 42, // number -> dropped
        purpose: "design", // kept
        extra: "ignore me", // unknown -> dropped
      }),
    );
    expect(await c.extract({ text: "x" })).toEqual({ alias: "ranjit@upi", purpose: "design" });
  });

  it("rejects a negative or non-integer amountMinor, accepts a safe non-negative integer", async () => {
    expect(await client(okFetch({ amountMinor: -5 })).extract({ text: "x" })).toEqual({});
    expect(await client(okFetch({ amountMinor: 1.5 })).extract({ text: "x" })).toEqual({});
    expect(await client(okFetch({ amountMinor: 50000 })).extract({ text: "x" })).toEqual({ amountMinor: 50000 });
  });
});
