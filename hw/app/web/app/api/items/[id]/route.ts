import type { NextRequest } from "next/server";
import { canAccess } from "@/lib/access";
import { authorized, forbidden, itemId, json, missing, pool, type ItemContext } from "../../_shared";

export async function GET(req: NextRequest, context: ItemContext) {
  const user = authorized(req, "results");
  if (!user) return forbidden();
  const id = itemId((await context.params).id);
  if (!id) return missing();
  const { rows: [item] } = await pool.query(
    `SELECT id, batch_id, unit_id, urgent, line_no, message, msg_len, received_at,
            status, original_status, seq, attempts, upstream, request_id, category,
            intent, conf_pct, reply_len, reply_draft, ttft_ms, finished_at
     FROM items WHERE id = $1`, [id],
  );
  if (!item) return missing();
  if (!canAccess(user, "results", item.unit_id)) return forbidden();
  return json({ item });
}
