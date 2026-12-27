import { afterEach, describe, expect, it, vi } from "vitest";
import { smokeConfig } from "./playwright.ts";

/** The one web server a configuration starts, in the image, where the guard lets it. */
function webServer(config: ReturnType<typeof smokeConfig>) {
  const servers = [config.webServer ?? []].flat();
  expect(servers).toHaveLength(1);
  return servers[0];
}

describe("smokeConfig's server", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("serves the build with vite preview by default, on the app's port", () => {
    vi.stubEnv("HM_VISUAL_CONTAINER", "1");
    vi.stubEnv("SMOKE_BASE_URL", "");
    const server = webServer(smokeConfig({ port: 4100, engines: ["chromium"] }));
    expect(server?.command).toBe(
      "pnpm exec vite preview --host 127.0.0.1 --port 4100 --strictPort",
    );
    expect(server?.url).toBe("http://127.0.0.1:4100");
  });

  it("serves it with the app's own command when it gives one", () => {
    vi.stubEnv("HM_VISUAL_CONTAINER", "1");
    vi.stubEnv("SMOKE_BASE_URL", "");
    const server = webServer(
      smokeConfig({
        port: 4101,
        engines: ["chromium"],
        serve: (port) => `node preview/serve.ts --port ${port}`,
      }),
    );
    expect(server?.command).toBe("node preview/serve.ts --port 4101");
    expect(server?.url).toBe("http://127.0.0.1:4101");
  });

  it("starts no server for a deployment", () => {
    vi.stubEnv("HM_VISUAL_CONTAINER", "1");
    vi.stubEnv("SMOKE_BASE_URL", "https://example.test/");
    const config = smokeConfig({ port: 4102, engines: ["chromium"], serve: () => "never" });
    expect(config.webServer).toBeUndefined();
    expect(config.use?.baseURL).toBe("https://example.test");
  });
});
