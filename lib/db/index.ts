import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";

import * as schema from "./schema";

let _db: NeonHttpDatabase<typeof schema> | null = null;

/**
 * When pointing at a local Neon HTTP proxy (see docker-compose.yml), route the
 * serverless driver's /sql calls to it over plain HTTP. Production Neon hosts
 * are left untouched (they use the default secure endpoint).
 */
function configureLocalProxy(connectionString: string) {
  let host: string;
  try {
    host = new URL(connectionString).hostname;
  } catch {
    return;
  }
  if (host === "db.localtest.me" || host === "localhost") {
    neonConfig.fetchEndpoint = `http://${host}:4444/sql`;
    neonConfig.useSecureWebSocket = false;
    neonConfig.poolQueryViaFetch = true;
  }
}

function getDb(): NeonHttpDatabase<typeof schema> {
  if (_db) return _db;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env and add your Neon connection string.",
    );
  }

  configureLocalProxy(connectionString);
  const sql = neon(connectionString);
  _db = drizzle(sql, { schema });
  return _db;
}

// Lazy proxy: the connection is only validated on first query, so `next build`
// works without DATABASE_URL while every real query still gets a live client.
export const db = new Proxy({} as NeonHttpDatabase<typeof schema>, {
  get(_target, prop) {
    const instance = getDb();
    const value = Reflect.get(instance, prop);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export { schema };
