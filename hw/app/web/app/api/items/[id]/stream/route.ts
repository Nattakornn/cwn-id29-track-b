import type { NextRequest } from "next/server";
import { Client, type Notification } from "pg";
import { canAccess } from "@/lib/access";
import { authorized, forbidden, itemId, missing, pool, type ItemContext } from "../../../_shared";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest, context: ItemContext) {
  const user = authorized(req, "results");
  if (!user) return forbidden();
  const id = itemId((await context.params).id);
  if (!id) return missing();
  const { rows: [item] } = await pool.query("SELECT unit_id FROM items WHERE id = $1", [id]);
  if (!item) return missing();
  if (!canAccess(user, "results", item.unit_id)) return forbidden();

  // LISTEN is scoped to a PostgreSQL session. Never occupy the pool used for
  // normal requests for the lifetime of an EventSource connection.
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  const channel = "item_" + id; // itemId accepts only decimal digits.
  const encoder = new TextEncoder();
  let closed = false;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let controller: ReadableStreamDefaultController<Uint8Array>;
  function close() {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    req.signal.removeEventListener("abort", close);
    client.off("notification", notify);
    void client.end().catch(() => {});
    try { controller.close(); } catch { /* already cancelled by the client */ }
  }
  function write(chunk: string) {
    if (closed) return;
    try { controller.enqueue(encoder.encode(chunk)); } catch { close(); }
  }

  async function snapshot(event: string) {
    if (closed) return;
    const { rows: [row] } = await client.query(
      `SELECT id, status, reply_draft, ttft_ms, attempts FROM items
       WHERE id = $1 AND unit_id = $2`, [id, item.unit_id],
    );
    if (closed) return;
    if (!row) return close();
    function send(name: string) {
      write(`event: ${name}\ndata: ${JSON.stringify(row)}\n\n`);
    }
    if (event === "reset") send("reset");
    send("draft");
    if (row.status !== "QUEUED" && row.status !== "PROCESSING") {
      send("final");
      close();
    }
  }

  // Queue the initial read first and all subsequent notifications in order.
  let queue = Promise.resolve();
  function notify(event: Notification) {
    if (event.channel === channel) {
      queue = queue.then(() => snapshot(event.payload ?? "draft")).catch(close);
    }
  }
  const stream = new ReadableStream<Uint8Array>({
    start(output) {
      controller = output;
      if (req.signal.aborted) return close();
      req.signal.addEventListener("abort", close, { once: true });
      client.on("error", close);
      client.on("notification", notify);
      queue = (async () => {
        await client.connect();
        if (closed) return;
        await client.query("LISTEN " + channel);
        await snapshot("draft");
        if (!closed) {
          heartbeat = setInterval(() => write(": keepalive\n\n"), 15000);
        }
      })().catch(close);
    },
    cancel: close,
  });
  return new Response(stream, { headers: {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-store, no-transform",
    "X-Accel-Buffering": "no",
  } });
}
