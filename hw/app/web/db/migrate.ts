import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { seed } from "./seed";

async function migrate() {
  const sql = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query("BEGIN");
    await db.query(sql);
    await seed(db);
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    await db.end();
  }
}

migrate().catch(error => {
  console.error("Database migration failed", error.code ?? error.name);
  process.exitCode = 1;
});
