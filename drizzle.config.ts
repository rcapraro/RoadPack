import "dotenv/config";
import { neonConfig } from "@neondatabase/serverless";
import { defineConfig } from "drizzle-kit";

// When targeting the local Neon proxy (docker-compose.yml), route the neon
// websocket driver that drizzle-kit uses to the proxy's :4444/v2 endpoint.
const url = process.env.DATABASE_URL ?? "";
try {
  const host = new URL(url).hostname;
  if (host === "db.localtest.me" || host === "localhost") {
    neonConfig.useSecureWebSocket = false;
    neonConfig.pipelineConnect = false;
    neonConfig.wsProxy = (h) => `${h}:4444/v2`;
    neonConfig.webSocketConstructor = globalThis.WebSocket;
  }
} catch {
  // ignore malformed URL — drizzle-kit will surface its own error
}

export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url,
  },
  verbose: true,
  strict: true,
});
