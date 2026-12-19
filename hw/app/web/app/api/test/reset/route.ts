import type { NextRequest } from "next/server";
import { forbidden, json, testEnabled, transaction } from "../../_shared";

export async function POST(req: NextRequest) {
  if (!testEnabled(req)) return forbidden();
  return transaction(async db => {
    await db.query("SELECT pg_advisory_xact_lock(6)");
    await db.query("UPDATE dispatcher_state SET paused=false, consecutive_urgent=0, next_seq=0 WHERE id=1");
    // Wake open streams on commit. Cascades remove items, attempts and overrides.
    // Keep primary keys monotonic so an in-flight attempt cannot target new work.
    await db.query("SELECT pg_notify('item_' || id::text, 'reset') FROM items WHERE status IN ('QUEUED','PROCESSING')");
    await db.query("DELETE FROM batches");
    await db.query("DELETE FROM upstream_stats");
    return json({ ok: true });
  });
}
