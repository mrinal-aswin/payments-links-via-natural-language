import { buildApp } from "./app";
import { attachStatic } from "./static";
import { SqliteStore } from "../store/sqlite";
import { MockProvider } from "../rail/provider";
import { createModelClient } from "../parser/model-factory";
import { loadConfig, NON_DEPLOYABLE_BANNER, assertMockRail, assertProdConfig, envStr } from "../config";

/** Bootstrap the practice server. Refuses a live rail; serves the SPA when built. */
async function main(): Promise<void> {
  assertMockRail();
  assertProdConfig();
  const config = loadConfig();
  // eslint-disable-next-line no-console
  console.log(NON_DEPLOYABLE_BANNER);
  const store = new SqliteStore(envStr("DB_PATH", ":memory:"));
  const model = createModelClient();
  const app = buildApp({ store, provider: new MockProvider("none"), publicBaseUrl: config.publicBaseUrl, model });
  if (model) {
    // eslint-disable-next-line no-console
    console.log(`LLM fallback ENABLED (${model.id()}) — NL intent text is sent to the model on a fillable gap.`);
  }
  await attachStatic(app, envStr("WEB_DIST", "web/dist"));
  const host = envStr("HOST", "0.0.0.0");
  await app.listen({ port: config.port, host });
  // eslint-disable-next-line no-console
  console.log(`payments-links practice server on http://${host}:${config.port} (mock rail) — ${config.publicBaseUrl}`);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
