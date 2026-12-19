import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { claim, dispatch, nextState, recoverStale } from "../dispatcher";
import { SYSTEM_PROMPT } from "../lib/prompt";
import { preferUrgent } from "../lib/rules";

const initial = { paused: false, next_seq: 0, consecutive_urgent: 0 };

test("G4 numbers 10 normal + 5 + 5 urgent in 4:1 order, ignoring retries", () => {
  let state = initial;
  let normal = 10, urgent = 10;
  const order: string[] = [];
  while (normal + urgent > 0) {
    const pick = urgent > 0 && preferUrgent(normal > 0, state.consecutive_urgent);
    if (pick) urgent--; else normal--;
    state = nextState(state, { urgent: pick, seq: null });
    order.push(pick ? "U" : "N");
    expect(state.next_seq).toBe(order.length);
    expect(nextState(state, { urgent: !pick, seq: 1 })).toEqual(state);
  }
  expect(order.join("")).toBe("UUUUNUUUUNUUNNNNNNNN");
});

test("G4 allows any urgent streak until a normal item arrives", () => {
  let state = initial;
  for (let i = 0; i < 9; i++) {
    expect(preferUrgent(false, state.consecutive_urgent)).toBe(true);
    state = nextState(state, { urgent: true, seq: null });
  }
  expect(preferUrgent(true, state.consecutive_urgent)).toBe(false);
});

function response() {
  const events = [
    { choices: [{ delta: { content: '{"category":"ORDER","intent":"track_order","reply":"' },
      logprobs: { content: [{ token: "ORDER", logprob: 0 }] } }] },
    { choices: [{ delta: { content: "Your order " } }] },
    { choices: [{ delta: { content: 'has shipped."}' } }] },
    { usage: { completion_tokens: 7 } },
  ];
  return new Response(events.map(x => "data: " + JSON.stringify(x) + "\n\n").join("") + "data: [DONE]\n\n",
    { headers: { "X-Upstream": "a:8001, b:8002", "X-Request-Id": "abc123" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const job = {
  id: "1", started: "2026-01-01 00:00:00+00", attempts: 2, seq: 1, urgent: false,
  message: "  [[ORDER:90:120]] where is my order  ", msg_len: 17,
};

function stubAI() {
  vi.stubEnv("AI_API_KEY", randomUUID());
  vi.stubEnv("AI_BASE_URL", "http://nginx:8080/");
  vi.stubEnv("AI_MODEL", "baseline");
  const fetchMock = vi.fn(async (_url: string, _options: RequestInit) => response());
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function recordingPool() {
  const query = vi.fn(async (_sql: string, _params?: unknown[]) => ({ rowCount: 1 }));
  const pool = { query, connect: async () => ({ query, release() {} }) } as unknown as Pool;
  return { pool, calls: query.mock.calls };
}

test.each(["mock", "gpu"])("Dispatcher sends streaming request and decoded drafts in %s", async mode => {
  vi.stubEnv("AI_MODE", mode);
  const fetchMock = stubAI();
  const { pool, calls } = recordingPool();
  await dispatch(pool, job);
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe("http://nginx:8080/v1/chat/completions");
  expect(options.method).toBe("POST");
  expect(options.headers).toMatchObject({ Authorization: "Bearer " + process.env.AI_API_KEY, "X-Attempt": "2" });
  expect(JSON.parse(String(options.body))).toEqual({
    model: "baseline", messages: [{ role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: mode === "mock" ? job.message.trim() : "where is my order" }],
    temperature: 0, max_tokens: 256, stream: true, stream_options: { include_usage: true },
    logprobs: true, top_logprobs: 1,
  });
  expect(calls.filter(([sql]) => sql.includes("'draft'")).map(([, params]) => params?.[3]))
    .toEqual(["", "Your order ", "Your order has shipped."]);
  expect(calls.find(([sql]) => sql.includes("INSERT INTO item_attempts"))?.[1])
    .toEqual(["1", 2, "b:8002", "abc123", 200, expect.any(Number), expect.any(Number), null]);
  expect(calls.filter(([sql]) => sql.includes("INSERT INTO upstream_stats")).map(([, params]) => params))
    .toEqual([["a:8001", false], ["b:8002", true]]);
});

test("G5 aborts an open response body after 60s even if headers arrived immediately", async () => {
  vi.useFakeTimers();
  stubAI().mockImplementation(async (_, options) => new Response(new ReadableStream({
    start(controller) {
      options.signal?.addEventListener("abort", () => controller.error(new Error("aborted")));
    },
  })));
  const { pool, calls } = recordingPool();
  const work = dispatch(pool, job);
  await vi.advanceTimersByTimeAsync(60_000);
  await work;
  expect(calls.find(([sql]) => sql.includes("INSERT INTO item_attempts"))?.[1])
    .toEqual(["1", 2, null, null, 0, null, 60_000, "timeout"]);
  expect(calls.some(([sql]) => sql.includes("'reset'"))).toBe(true);
});

// Set DISPATCHER_TEST_DATABASE_URL to run the real PostgreSQL lock/rollback tests.
// A unique schema isolates each run from application tables, including reset.
const connectionString = process.env.DISPATCHER_TEST_DATABASE_URL;
describe.skipIf(!connectionString)("PostgreSQL outbox", () => {
  const schema = "test_" + randomUUID().replaceAll("-", "");
  const pool = new Pool({ connectionString, options: "-c search_path=" + schema });
  beforeAll(async () => {
    await pool.query("CREATE SCHEMA " + schema);
    await pool.query(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
    await pool.query(`
      INSERT INTO units VALUES ('U1','test');
      INSERT INTO users (id,username,password_hash,role,unit_id) VALUES (1,'test','','staff','U1');
      INSERT INTO batches (id,user_id,unit_id,urgent,item_count)
        VALUES (1,1,'U1',false,10),(2,1,'U1',true,5),(3,1,'U1',true,5);
    `);
  });
  beforeEach(async () => {
    await pool.query(`
      TRUNCATE items, upstream_stats RESTART IDENTITY CASCADE;
      UPDATE dispatcher_state SET paused=false, next_seq=0, consecutive_urgent=0;
      INSERT INTO items(batch_id,unit_id,urgent,line_no,message,msg_len)
        SELECT id, unit_id, urgent, n, 'where is my order', 17 FROM batches,
          generate_series(1,item_count) n ORDER BY id,n;
    `);
  });
  afterAll(async () => {
    await pool.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
    await pool.end();
  });

  test("G4 pause, 8 concurrent claimants, FIFO tie-break, and stable retry sequence", async () => {
    await pool.query("UPDATE dispatcher_state SET paused=true");
    expect(await claim(pool)).toBeNull();
    await pool.query("UPDATE dispatcher_state SET paused=false");
    for (let i = 0; i < 3; i++) await Promise.all(Array.from({ length: 8 }, () => claim(pool)));
    const { rows } = await pool.query("SELECT id, seq FROM items ORDER BY seq");
    expect(rows.map(r => Number(r.id))).toEqual([11,12,13,14,1,15,16,17,18,2,19,20,3,4,5,6,7,8,9,10]);
    expect(rows.map(r => r.seq)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    await pool.query("UPDATE items SET status='QUEUED' WHERE seq=1");
    expect(await claim(pool)).toMatchObject({ seq: 1, attempts: 2 });
    expect((await pool.query("SELECT * FROM dispatcher_state")).rows[0]).toMatchObject({
      next_seq: 20, consecutive_urgent: 0,
    });
  });

  test("G5 stale recovery, delayed retry, three failures and no fourth attempt", async () => {
    await pool.query("DELETE FROM items WHERE id<>1");
    const first = (await claim(pool))!;
    await pool.query(`UPDATE items SET processing_started_at=now()-interval '71 seconds', reply_draft='partial'`);
    await Promise.all([recoverStale(pool), recoverStale(pool)]);
    expect(await claim(pool)).toBeNull();
    expect((await pool.query("SELECT * FROM items")).rows[0])
      .toMatchObject({ attempts: 1, status: "QUEUED", reply_draft: "" });
    const ai = stubAI().mockImplementation(async () => new Response("", { status: 500 }));
    for (const attempts of [2, 3]) {
      await pool.query("UPDATE items SET next_attempt_at=now()");
      const retry = (await claim(pool))!;
      expect(retry).toMatchObject({ attempts, seq: first.seq });
      await dispatch(pool, retry);
    }
    expect(ai).toHaveBeenCalledTimes(2);
    expect(await claim(pool)).toBeNull();
    expect((await pool.query("SELECT * FROM items")).rows[0])
      .toMatchObject({ attempts: 3, status: "ERROR", original_status: "ERROR" });
    expect((await pool.query("SELECT http_status FROM item_attempts ORDER BY attempt_no")).rows
      .map(r => r.http_status)).toEqual([0, 500, 500]);
  });

  test("late results cannot overwrite a retry or count twice in upstream_stats", async () => {
    const first = (await claim(pool))!;
    await pool.query("UPDATE items SET processing_started_at=now()-interval '71 seconds' WHERE id=$1", [first.id]);
    await recoverStale(pool);
    await pool.query("UPDATE items SET next_attempt_at=now()");
    const retry = (await claim(pool))!;
    stubAI();
    await dispatch(pool, first);
    await dispatch(pool, retry);
    expect((await pool.query("SELECT * FROM items WHERE id=$1", [first.id])).rows[0])
      .toMatchObject({ status: "OK", original_status: "OK", upstream: "b:8002", attempts: 2,
        reply_draft: "Your order has shipped.", conf_pct: 100, request_id: "abc123" });
    expect((await pool.query("SELECT upstream,count,last_ok FROM upstream_stats ORDER BY upstream")).rows)
      .toEqual([{ upstream: "a:8001", count: 0, last_ok: false }, { upstream: "b:8002", count: 1, last_ok: true }]);
  });
});
