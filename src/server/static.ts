import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { FastifyInstance } from "fastify";

const API_PREFIXES = ["/v1", "/parse", "/webhooks", "/healthz", "/readyz", "/metrics"];

/**
 * Serve the built SPA (`web/dist`) from the same Fastify process (single origin, no CORS).
 * Opt-in — the prod bootstrap calls this; buildApp/tests stay API-only. Assets go through
 * @fastify/static; unknown non-API GETs fall back to index.html (served from memory so the
 * leak-proof headers stick). `/i/*` gets `noindex`/`no-referrer`/`no-store` and the shell
 * carries no sensitive data (details load via POST /details on a gesture).
 */
export async function attachStatic(app: FastifyInstance, distDir: string): Promise<void> {
  const root = resolve(distDir); // @fastify/static requires an ABSOLUTE root (a relative WEB_DIST would throw)
  const indexPath = join(root, "index.html");
  if (!existsSync(indexPath)) return; // no build present -> API-only
  const indexHtml = readFileSync(indexPath, "utf8");
  const fastifyStatic = (await import("@fastify/static")).default;
  await app.register(fastifyStatic, { root, wildcard: false, index: false });

  app.setNotFoundHandler((req, reply) => {
    const url = req.url.split("?")[0];
    if (req.method !== "GET" || API_PREFIXES.some((p) => url === p || url.startsWith(p + "/"))) {
      reply.code(404).send({ object: "not_found" });
      return;
    }
    if (url.startsWith("/i/")) {
      reply
        .header("X-Robots-Tag", "noindex, nofollow")
        .header("Referrer-Policy", "no-referrer")
        .header("Cache-Control", "no-store");
    }
    reply.type("text/html").send(indexHtml);
  });
}
