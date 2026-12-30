import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

// Chrome installé en local, Chromium de Playwright dans l'intégration continue.
const canal = process.env.CI ? {} : { channel: "chrome" };

export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1, // L'API simulée garde un état partagé en mémoire.
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: process.env.ADRESSE ?? "http://localhost:3210", locale: "fr-FR", trace: "retain-on-failure" },
  projects: [
    { name: "ordinateur", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 }, ...canal } },
    { name: "mobile", use: { ...devices["Pixel 7"], ...canal } },
  ],
});
