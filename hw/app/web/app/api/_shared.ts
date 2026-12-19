import { compare } from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { Pool, type PoolClient } from "pg";
import { canAccess, type Action } from "@/lib/access";
import { createAuth, type StoredUser } from "@/lib/auth";

// Next builds each route separately. Keep the session store and connection pool
// on the server process so a login is visible to every route and hot reload.
const shared = globalThis as typeof globalThis & {
  supportPool?: Pool;
  supportAuth?: ReturnType<typeof createAuth>;
};
export const pool = shared.supportPool ??= new Pool({ connectionString: process.env.DATABASE_URL });
export const auth = shared.supportAuth ??= createAuth(async username => {
  const result = await pool.query<StoredUser>(
    "SELECT id, username, password_hash, role, unit_id FROM users WHERE username = $1",
    [username],
  );
  return result.rows[0] ?? null;
}, compare);

export const cookieName = "support_session";
export function currentUser(req: NextRequest) {
  return auth.session(req.cookies.get(cookieName)?.value);
}

export function authorized(req: NextRequest, action: Action) {
  const user = currentUser(req);
  return canAccess(user, action, user?.unit_id ?? undefined) ? user : null;
}

export function json(data: unknown, status = 200, headers?: Record<string, string>) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}
export const forbidden = () => json({ error: "ไม่มีสิทธิ์เข้าถึง" }, 403);
export const missing = () => json({ error: "ไม่พบรายการ" }, 404);
export const invalid = () => json({ error: "รูปแบบคำขอไม่ถูกต้อง" }, 400);

export async function body(req: NextRequest): Promise<Record<string, unknown>> {
  const data = await req.json().catch(() => null);
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}

export function testEnabled(req: NextRequest) {
  return process.env.ENABLE_TEST_API === "1" && !!process.env.TEST_KEY &&
    req.headers.get("X-Test-Key") === process.env.TEST_KEY;
}

export type ItemContext = { params: Promise<{ id: string }> };
export function itemId(value: unknown): string | null {
  if (typeof value !== "string" && !Number.isSafeInteger(value)) return null;
  const id = String(value);
  return /^[1-9]\d{0,18}$/.test(id) && BigInt(id) <= 9223372036854775807n ? id : null;
}

export async function transaction(run: (client: PoolClient) => Promise<Response>) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const response = await run(client);
    await client.query(response.ok ? "COMMIT" : "ROLLBACK");
    return response;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function pendingCount(db: Pool | PoolClient) {
  const { rows } = await db.query<{ pending: number }>(
    "SELECT count(*)::int AS pending FROM items WHERE NOT urgent AND status IN ('QUEUED','PROCESSING')",
  );
  return rows[0].pending;
}
