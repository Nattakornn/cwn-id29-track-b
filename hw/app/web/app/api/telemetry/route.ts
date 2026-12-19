import type { NextRequest } from "next/server";
import { authorized, forbidden, json, pendingCount, pool } from "../_shared";

export async function GET(req: NextRequest) {
  if (!authorized(req, "telemetry")) return forbidden();
  // NGINX reports Docker IPs. Use the configured names only until the first
  // request to each port, including immediately after a test reset.
  const mock = process.env.AI_MODE === "mock";
  const addresses = mock
    ? ["mock-ai-0:8001", "mock-ai-1:8002"]
    : ["127.0.0.1:8001", "127.0.0.1:8002"];
  const [pending, { rows }] = await Promise.all([
    pendingCount(pool),
    pool.query(
      `WITH stats AS (
         SELECT upstream, count, last_ok,
                COALESCE(last_ok_at >= now() - interval '30 seconds', false) AS recent
         FROM upstream_stats
         UNION ALL
         SELECT addr, 0, true, false FROM unnest($1::text[]) AS configured(addr)
         WHERE NOT EXISTS (SELECT 1 FROM upstream_stats s WHERE right(s.upstream, 5) = right(addr, 5))
       )
       SELECT upstream, count, CASE WHEN NOT last_ok OR (NOT recent AND bool_or(recent) OVER ())
         THEN 'down' ELSE 'up' END AS state
       FROM stats ORDER BY upstream`, [addresses],
    ),
  ]);
  return json({ pending, upstreams: rows });
}
