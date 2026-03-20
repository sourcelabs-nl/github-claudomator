import { defineConfig } from "@playwright/test";
import path from "path";

const testDataDir = path.join(__dirname, ".test-data");
const testConfigPath = path.join(__dirname, "config.yaml");

export default defineConfig({
  testDir: "./tests",
  timeout: 30_000,
  retries: 0,
  workers: 1,  // Run tests serially to avoid shared database conflicts
  use: {
    baseURL: "http://localhost:3001",
    screenshot: "on",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
  webServer: {
    command: "npx next dev --port 3001",
    port: 3001,
    cwd: path.join(__dirname, ".."),
    reuseExistingServer: false,
    env: {
      ...process.env,
      TEST_MODE: "true",
      TEST_DATA_DIR: testDataDir,
      CONFIG_PATH: testConfigPath,
      PORT: "3001",
      PATH: `${path.join(__dirname, "bin")}:${process.env.PATH}`,
    },
    timeout: 30_000,
  },
  globalSetup: "./setup/global-setup.ts",
  globalTeardown: "./setup/global-teardown.ts",
});
