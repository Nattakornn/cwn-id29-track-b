import { hash } from "bcryptjs";
import type { Client } from "pg";
import { mockAccounts } from "../lib/auth";

export async function seed(db: Client) {
  await db.query(`INSERT INTO units (id, name) VALUES ('U1', 'ทีมอีเมล'), ('U2', 'ทีมแชต')
                  ON CONFLICT (id) DO NOTHING`);
  for (const account of mockAccounts()) {
    await db.query(
      `INSERT INTO users (username, password_hash, role, unit_id) VALUES ($1, $2, $3, $4)
       ON CONFLICT (username) DO NOTHING`,
      [account.username, await hash(account.password, 10), account.role, account.unit_id],
    );
  }
}
