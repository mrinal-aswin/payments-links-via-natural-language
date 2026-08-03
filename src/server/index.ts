import { buildApp } from "./app";
import { SqliteStore } from "../store/sqlite";
import { MockProvider } from "../rail/provider";
import { loadConfig, NON_DEPLOYABLE_BANNER, assertMockRail } from "../config";
import { envStr } from "../config";

/** Bootstrap the practice server. Refuses to run against a live rail. */
async function main(): Promise<void> {
  assertMockRail();
  const config = loadConfig();
  // eslint-disable-next-line no-console
  console.log(NON_DEPLOYABLE_BANNER);
  const store = new SqliteStore(envStr("DB_PATH", ":memory:"));
  const app = buildApp({ store, provider: new MockProvider("none"), publicBaseUrl: config.publicBaseUrl });
  await app.listen({ port: config.port, host: "127.0.0.1" });
  // eslint-disable-next-line no-console
  console.log(`payments-links practice server on http://127.0.0.1:${config.port} (mock rail)`);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
