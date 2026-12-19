import type { NextRequest } from "next/server";
import { validateBatch } from "@/lib/rules";
import { authorized, body, forbidden, invalid, json, pendingCount, transaction } from "../_shared";

export async function POST(req: NextRequest) {
  const user = authorized(req, "submit");
  if (!user) return forbidden();
  const input = await body(req);
  const { lines } = input;
  const urgent = input.urgent ?? false;
  if (typeof urgent !== "boolean") return invalid();
  // For array input preserve a trailing empty element through validateBatch's
  // single trailing-newline removal.
  const text = typeof lines === "string" ? lines :
    Array.isArray(lines) && lines.every(line => typeof line === "string" && !line.includes("\n"))
      ? lines.join("\n") + "\n" : null;
  if (text === null || text.includes("\0")) return invalid();
  const batch = validateBatch(text, urgent, 0);
  if (!batch.ok) return json({ error: batch.error }, batch.status);

  return transaction(async db => {
    await db.query("SELECT pg_advisory_xact_lock(6)");
    if (!urgent) {
      const checked = validateBatch(text, urgent, await pendingCount(db));
      if (!checked.ok) {
        return json({ error: checked.error }, checked.status,
          checked.status === 429 ? { "Retry-After": String(checked.retryAfter) } : undefined);
      }
    }
    const { rows: [saved] } = await db.query(
      `INSERT INTO batches (user_id, unit_id, urgent, item_count)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [user.id, user.unit_id, urgent, batch.items.length],
    );
    const { rows } = await db.query(
      `INSERT INTO items (batch_id, unit_id, urgent, line_no, message, msg_len)
       SELECT $1, $2, $3, line_no, message, msg_len
       FROM unnest($4::text[], $5::int[]) WITH ORDINALITY AS input(message, msg_len, line_no)
       ORDER BY line_no RETURNING id, line_no, status`,
      [saved.id, user.unit_id, urgent, batch.items.map(i => i.message), batch.items.map(i => i.msg_len)],
    );
    return json({ batch_id: saved.id, items: rows }, 201);
  });
}
