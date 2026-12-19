import { json, pool } from "../_shared";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = await pool.query("SELECT id FROM dispatcher_state WHERE id = 1");
    if (state.rowCount === 1) return json({ status: "ok" });
  } catch {
    // Migration can still be in progress when the first readiness probe arrives.
  }
  return json({ status: "unavailable" }, 503);
}
