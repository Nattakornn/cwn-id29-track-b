import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { Pool, type PoolClient } from "pg";
import { readCompletion } from "../lib/parse";
import { SYSTEM_PROMPT } from "../lib/prompt";
import { ATTEMPT_TIMEOUT_MS, MAX_ATTEMPTS, evaluate, failureStatus, preferUrgent } from "../lib/rules";

const WORKERS = 8;
const POLL_MS = 200;
type State = { paused: boolean; consecutive_urgent: number; next_seq: number };
type Candidate = { id: string; urgent: boolean; seq: number | null };
type Job = {
  id: string; attempts: number; started: string;
  message: string; msg_len: number; seq: number; urgent: boolean;
};
type Completion = Awaited<ReturnType<typeof readCompletion>>;
type Attempt = {
  upstreams: string[];
  requestId: string | null;
  httpStatus: number;
  ttft: number | null;
  total: number;
  error: string | null;
  completion: Completion;
};

async function transaction<T>(pool: Pool, work: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await work(db);
    await db.query(result === null ? "ROLLBACK" : "COMMIT");
    return result;
  } catch (err) {
    await db.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    db.release();
  }
}

// G4 counts only newly numbered items, even when a retry changes priority queues.
export function nextState(state: State, item: Pick<Candidate, "urgent" | "seq">): State {
  if (item.seq !== null) return state;
  return {
    paused: state.paused,
    next_seq: state.next_seq + 1,
    consecutive_urgent: item.urgent ? state.consecutive_urgent + 1 : 0,
  };
}

export function claim(pool: Pool): Promise<Job | null> {
  return transaction(pool, async db => {
    const [state] = (await db.query<State>(`
      SELECT paused, consecutive_urgent, next_seq FROM dispatcher_state WHERE id = 1 FOR UPDATE
    `)).rows;
    if (state.paused) return null;
    const [normal] = (await db.query<{ waiting: boolean }>(`
      SELECT EXISTS (SELECT 1 FROM items WHERE status = 'QUEUED' AND NOT urgent AND seq IS NULL) AS waiting
    `)).rows;
    const [item] = (await db.query<Candidate>(`
      SELECT id, urgent, seq FROM items
       WHERE status = 'QUEUED' AND next_attempt_at <= now() AND attempts < $2
       ORDER BY (urgent = $1) DESC, received_at, id
       LIMIT 1 FOR UPDATE SKIP LOCKED
    `, [preferUrgent(normal.waiting, state.consecutive_urgent), MAX_ATTEMPTS])).rows;
    if (!item) return null;

    const updated = nextState(state, item);
    if (item.seq === null) {
      await db.query(`
        UPDATE dispatcher_state SET next_seq = $1, consecutive_urgent = $2 WHERE id = 1
      `, [updated.next_seq, updated.consecutive_urgent]);
    }
    const [job] = (await db.query<Job>(`
      UPDATE items SET status = 'PROCESSING', attempts = attempts + 1, seq = COALESCE(seq, $2),
             processing_started_at = clock_timestamp(), upstream = NULL, request_id = NULL,
             ttft_ms = NULL, reply_draft = '', error = NULL
       WHERE id = $1
       RETURNING id, attempts, processing_started_at::text AS started, message, msg_len, seq, urgent
    `, [item.id, updated.next_seq])).rows;
    return job;
  });
}

// Preserve timestamp precision to fence off late writes after recovery or a test reset.
const currentAttempt = `id = $1 AND status = 'PROCESSING' AND attempts = $2
                        AND processing_started_at = $3::timestamptz`;
const identity = (job: Job) => [job.id, job.attempts, job.started];

async function recordStats(db: PoolClient, upstreams: string[], success: boolean) {
  // NGINX lists failed connections first. Lock addresses in a consistent order.
  const last = upstreams.at(-1);
  for (const address of [...new Set(upstreams)].sort()) {
    const ok = success && address === last;
    await db.query(`
      INSERT INTO upstream_stats (upstream, count, last_ok, last_ok_at, last_fail_at)
      VALUES ($1, CASE WHEN $2 THEN 1 ELSE 0 END, $2,
              CASE WHEN $2 THEN clock_timestamp() END, CASE WHEN NOT $2 THEN clock_timestamp() END)
      ON CONFLICT (upstream) DO UPDATE SET
        count = upstream_stats.count + excluded.count, last_ok = excluded.last_ok,
        last_ok_at = COALESCE(excluded.last_ok_at, upstream_stats.last_ok_at),
        last_fail_at = COALESCE(excluded.last_fail_at, upstream_stats.last_fail_at)
    `, [address, ok]);
  }
}

async function finish(db: PoolClient, job: Job, attempt: Attempt) {
  const { completion, upstreams, requestId, httpStatus, ttft, total, error } = attempt;
  const answer = completion?.answer;
  const status = answer ? evaluate({ L: job.msg_len, ...answer }) : failureStatus(job.attempts);
  const upstream = upstreams.at(-1) ?? null;
  const changed = await db.query(`
    UPDATE items SET status = $4, original_status = NULLIF($4, 'QUEUED'),
           processing_started_at = NULL,
           next_attempt_at = CASE WHEN $4 = 'QUEUED' THEN now() + interval '1 second' ELSE next_attempt_at END,
           finished_at = CASE WHEN $4 <> 'QUEUED' THEN now() END,
           upstream = $5, request_id = $6, error = $7, ttft_ms = $8,
           category = $9, intent = $10, conf_pct = $11, reply_len = $12, reply_draft = $13, raw = $14
     WHERE ${currentAttempt}
  `, [...identity(job), status, upstream, requestId, error, completion?.ttft_ms,
      answer?.category, answer?.intent, answer?.conf_pct, answer?.reply_len, answer?.reply ?? "", completion?.raw]);
  if (!changed.rowCount) return;
  await db.query(`
    INSERT INTO item_attempts (item_id, attempt_no, upstream, request_id, http_status, ttft_ms, total_ms, error)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  `, [job.id, job.attempts, upstream, requestId, httpStatus, ttft, total, error]);
  await recordStats(db, upstreams, Boolean(answer));
  const channel = "item_" + job.id;
  if (!answer) await db.query("SELECT pg_notify($1, 'reset')", [channel]);
  if (status !== "QUEUED") await db.query("SELECT pg_notify($1, 'final')", [channel]);
}

export async function recoverStale(pool: Pool) {
  return transaction(pool, async db => {
    const stale = await db.query<Job & {
      upstream: string | null; request_id: string | null; ttft_ms: number | null; elapsed: number;
    }>(`
      SELECT id, attempts, processing_started_at::text AS started, msg_len, upstream, request_id, ttft_ms,
             LEAST(2147483647, extract(epoch FROM (now() - processing_started_at)) * 1000)::int AS elapsed
        FROM items WHERE status = 'PROCESSING' AND processing_started_at < now() - interval '70 seconds'
       ORDER BY processing_started_at LIMIT $1 FOR UPDATE SKIP LOCKED
    `, [WORKERS]);
    for (const job of stale.rows) {
      // Claim already incremented attempts. Expiry consumes exactly that attempt.
      await finish(db, job, {
        upstreams: job.upstream ? [job.upstream] : [], requestId: job.request_id,
        httpStatus: 0, ttft: job.ttft_ms, total: job.elapsed, error: "stale processing", completion: null,
      });
    }
    return stale.rows.length;
  });
}

export async function dispatch(pool: Pool, job: Job) {
  const attempt: Attempt = {
    upstreams: [], requestId: null, httpStatus: 0, ttft: null, total: 0, error: null, completion: null,
  };
  const message = job.message.trim();
  const content = process.env.AI_MODE === "gpu"
    ? message.replace(/^\[\[[A-Z_]+:\d+:\d+\]\](?:\s+|$)/, "") : message;
  const controller = new AbortController();
  const startedAt = Date.now();
  const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
  try {
    const response = await fetch(process.env.AI_BASE_URL!.replace(/\/+$/, "") + "/v1/chat/completions", {
      method: "POST", signal: controller.signal, redirect: "manual",
      headers: {
        Authorization: "Bearer " + process.env.AI_API_KEY,
        "Content-Type": "application/json",
        "X-Attempt": String(job.attempts),
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "trained",
        messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content }],
        temperature: 0, max_tokens: 256, stream: true, stream_options: { include_usage: true },
        logprobs: true, top_logprobs: 1,
      }),
    });
    attempt.httpStatus = response.status;
    // $upstream_addr: ", " separates tried servers, " : " internal redirects. The last one answered.
    attempt.upstreams = (response.headers.get("X-Upstream") ?? "").split(/\s*,\s*|\s+:\s+/)
      .map(address => address.trim()).filter(address => address && address !== "-");
    attempt.requestId = response.headers.get("X-Request-Id");
    await pool.query(`UPDATE items SET upstream = $4, request_id = $5 WHERE ${currentAttempt}`,
      [...identity(job), attempt.upstreams.at(-1), attempt.requestId]);

    attempt.completion = await readCompletion(response, startedAt, async draft => {
      attempt.ttft = draft.ttft_ms;
      const updated = await pool.query(`
        UPDATE items SET reply_draft = $4, ttft_ms = $5 WHERE ${currentAttempt}
        RETURNING pg_notify('item_' || id::text, 'draft')
      `, [...identity(job), draft.reply_draft, draft.ttft_ms]);
      if (!updated.rowCount) controller.abort();
    });
    if (!attempt.completion) {
      attempt.error = response.status === 200 ? "invalid or incomplete stream" : "HTTP " + response.status;
    }
  } catch {
    attempt.error = "request or stream failed";
  } finally {
    clearTimeout(timer);
    attempt.total = Date.now() - startedAt;
    if (controller.signal.aborted || attempt.total > ATTEMPT_TIMEOUT_MS) {
      attempt.httpStatus = 0;
      attempt.error = "timeout";
      attempt.completion = null;
    }
  }
  await transaction(pool, db => finish(db, job, attempt));
}

async function main() {
  for (const key of ["DATABASE_URL", "AI_BASE_URL", "AI_API_KEY"]) {
    if (!process.env[key]) throw new Error("Missing " + key);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: WORKERS + 1 });
  pool.on("error", () => console.error("Dispatcher idle database connection lost"));
  let stopping = false;
  const stop = () => { stopping = true; };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);

  async function loop(recovery = false) {
    while (!stopping) {
      try {
        if (recovery) {
          await recoverStale(pool);
        } else {
          const job = await claim(pool);
          if (job) {
            await dispatch(pool, job);
            continue;
          }
        }
      } catch (err) {
        // Do not log database details, credentials or customer text.
        console.error("Dispatcher database operation failed", (err as { code?: string })?.code ?? "");
      }
      await sleep(recovery ? 1000 : POLL_MS);
    }
  }

  await Promise.all([loop(true), ...Array.from({ length: WORKERS }, () => loop())]);
  await pool.end();
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(err => {
    console.error("Dispatcher could not start", err.message);
    process.exitCode = 1;
  });
}
