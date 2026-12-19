import type { NextRequest } from "next/server";
import { body, forbidden, invalid, json, pool, testEnabled } from "../../_shared";

export async function POST(req: NextRequest) {
  if (!testEnabled(req)) return forbidden();
  const { paused } = await body(req);
  if (typeof paused !== "boolean") return invalid();
  await pool.query("UPDATE dispatcher_state SET paused = $1 WHERE id = 1", [paused]);
  return json({ paused });
}
