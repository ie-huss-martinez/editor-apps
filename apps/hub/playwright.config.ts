import { smokeConfig } from "@editor-apps/build-config/playwright";
import { appConfig } from "./src/app.config.ts";

// The build, served as Cloudflare serves it, with the headers in dist/_headers.
export default smokeConfig({
  port: 4188,
  engines: appConfig.engines,
  serve: (port) => `node preview/serve.ts --port ${port}`,
});
