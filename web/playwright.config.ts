import { defineConfig } from "@playwright/test";

/** Real-browser e2e, route-mocked (no backend). Runs in CI (chromium); browsers are not
 *  installed in the local practice sandbox. */
export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  use: { baseURL: "http://localhost:4173" },
  webServer: {
    command: "npm run preview -- --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
