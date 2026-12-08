import { defineConfig } from "vitest/config";

// The tools' pure logic and the preview's header rules: no browser, no Astro.
export default defineConfig({
  test: { include: ["src/**/*.test.ts", "preview/**/*.test.ts"] },
});
