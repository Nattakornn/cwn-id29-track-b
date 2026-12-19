import type { NextRequest } from "next/server";
import { authorized, forbidden, json, pool } from "../_shared";

export async function GET(req: NextRequest) {
  const user = authorized(req, "results");
  if (!user) return forbidden();
  const { rows } = await pool.query(
    `SELECT id, batch_id, unit_id, urgent, line_no, message, msg_len, received_at,
            status, original_status, seq, attempts, upstream, request_id, category,
            intent, conf_pct, reply_len, ttft_ms, finished_at
     FROM items WHERE ($1::text IS NULL OR unit_id = $1)
     ORDER BY received_at DESC, id DESC`,
    [user.unit_id],
  );
  return json({ items: rows });
}
