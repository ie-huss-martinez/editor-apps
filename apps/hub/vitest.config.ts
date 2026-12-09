import { defineConfig } from "vitest/config";

// The tools' logic, the preview's rules, and, in happy-dom (a file's
// `@vitest-environment` comment), the tools' components: no browser, no Astro.
export default defineConfig({
  test: { include: ["src/**/*.test.{ts,tsx}", "preview/**/*.test.ts"] },
});
