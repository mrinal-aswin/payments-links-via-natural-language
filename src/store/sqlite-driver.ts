import { createRequire } from "node:module";

/**
 * Load the built-in `node:sqlite` at RUNTIME via createRequire so bundlers
 * (Vite/vitest) don't try to statically resolve the new builtin at transform time.
 * Types still come from @types/node at compile time.
 */
const nodeRequire = createRequire(import.meta.url);
const sqlite = nodeRequire("node:sqlite") as typeof import("node:sqlite");

export const DatabaseSync = sqlite.DatabaseSync;
export type Database = InstanceType<typeof DatabaseSync>;
