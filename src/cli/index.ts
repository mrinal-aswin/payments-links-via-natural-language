import { Command } from "commander";
import { buildApp } from "../server/app";
import { SqliteStore } from "../store/sqlite";
import { MockProvider } from "../rail/provider";
import { loadConfig, NON_DEPLOYABLE_BANNER, assertMockRail, envStr } from "../config";
import { runCreate, runCollect, runStatus, runDemo, type FlowDeps } from "./flow";

function makeDeps(): FlowDeps {
  assertMockRail(); // refuse to run against a live rail
  const config = loadConfig();
  const store = new SqliteStore(envStr("DB_PATH", "./.plnl-practice.db"));
  const provider = new MockProvider("none");
  const app = buildApp({ store, provider, publicBaseUrl: config.publicBaseUrl });
  return { app, provider, publicBaseUrl: config.publicBaseUrl };
}

function print(lines: string[]): void {
  // eslint-disable-next-line no-console
  for (const l of lines) console.log(l);
}

const program = new Command();
program
  .name("plnl")
  .description("payment collect-links from natural language (PRACTICE, mock rail — no real money)");

program
  .command("parse <instruction>")
  .description("parse an NL instruction and show the confirmation (dry-run, creates nothing)")
  .action(async (instruction: string) => {
    const deps = makeDeps();
    print((await runCreate(instruction, { confirm: false }, deps)).lines);
    await deps.app.close();
  });

program
  .command("create <instruction>")
  .description("parse + create a collect link (requires --confirm; otherwise dry-run)")
  .option("--confirm", "confirm the parsed terms and mint the link", false)
  .action(async (instruction: string, opts: { confirm: boolean }) => {
    // eslint-disable-next-line no-console
    console.log(NON_DEPLOYABLE_BANNER);
    const deps = makeDeps();
    print((await runCreate(instruction, { confirm: opts.confirm }, deps)).lines);
    await deps.app.close();
  });

program
  .command("collect <token>")
  .description("trigger the collect for a link token (exactly-once, against the mock rail)")
  .option("--confirm", "confirm you intend to trigger the collect", false)
  .action(async (token: string, opts: { confirm: boolean }) => {
    const deps = makeDeps();
    if (!opts.confirm) {
      print(["DRY-RUN: pass --confirm to trigger the collect side-effect."]);
    } else {
      print(await runCollect(token, deps));
    }
    await deps.app.close();
  });

program
  .command("status <id>")
  .description("poll the status of a payment intent")
  .action(async (id: string) => {
    const deps = makeDeps();
    print(await runStatus(id, deps));
    await deps.app.close();
  });

program
  .command("demo <instruction>")
  .description("run the whole flow end-to-end in one process (mock rail)")
  .action(async (instruction: string) => {
    // eslint-disable-next-line no-console
    console.log(NON_DEPLOYABLE_BANNER);
    const deps = makeDeps();
    print(await runDemo(instruction, deps));
    await deps.app.close();
  });

program.parseAsync(process.argv);
