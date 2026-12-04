import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const url = process.env.DATABASE_URL?.trim() ?? "";
if (!url) {
  console.log("No DATABASE_URL — skipping migrate (local PGlite applies migrations on boot).");
  process.exit(0);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    id TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`);

const files = (await readdir("migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();

for (const file of files) {
  const done = await client.query("SELECT 1 FROM schema_migrations WHERE id = $1", [file]);
  if (done.rowCount) continue;
  const sql = await readFile(`migrations/${file}`, "utf8");
  await client.query("BEGIN");
  try {
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [file]);
    await client.query("COMMIT");
    console.log("applied", file);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

await client.end();
