import "dotenv/config";

import { migrate } from "drizzle-orm/neon-http/migrator";

import { db } from "./index";

/**
 * Applies the generated SQL migrations (drizzle/) using the neon-http driver —
 * the same transport the app uses at runtime. Works against the local Neon
 * proxy and against a real Neon database, so no websocket setup is required.
 *
 * Run `pnpm db:generate` first to (re)generate migrations from the schema.
 */
async function main() {
  console.log("⏳ Applying migrations…");
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("✅ Migrations applied.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("❌ Migration failed:", err);
    process.exit(1);
  });
