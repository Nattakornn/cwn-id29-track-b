import { test, expect, type Page } from '@playwright/test';
import {
  FINAL_RE,
  apiItems, apiPending, batchRows, closeAll, highlight, login, loginInNewContext, nginxLogLines, nginxLogSize, note,
  readBatchRows, readPending, readUpstreamRows, resetSystem, resultRow, rowByMessage, seq3, setDispatcherPaused,
  settle, submitAccepted, submitApi, submitApiChunks, submitViaUI, waitBatchFinal, waitFinal,
  waitHealthy, waitPending, type NginxLine,
} from '../helpers';

/**
 * Group 2 · §4.3 pick order · §4.4 retry · §4.5 queue limit 429 · §4.9 telemetry (TEST-PLAN.md §6 `queue.spec`):
 * TC-G4-1 · TC-G4-2 · TC-G5-1 → TC-G5-2 · TC-TEL-1 · TC-G6-1 → TC-G6-2 · TC-G6-3 → TC-G6-4
 * Cases that pause the Dispatcher resume it in finally; afterAll resumes it once more.
 */

const TAG = { tag: ['@group2'] };

test.beforeAll(async ({ request }) => {
  await waitHealthy(request);
});
test.afterAll(async ({ request }) => {
  await setDispatcherPaused(request, false);
});

type SeqRow = { seq: number; urgent: string; message: string };

/** reviewer1/staff1: (data-seq, data-urgent, result-message) of the given batches, ordered by seq. */
async function bySeq(page: Page, batchIds: string[]): Promise<SeqRow[]> {
  const rows = [];
  for (const b of batchIds) rows.push(...(await readBatchRows(page, b)));
  return rows.map(r => ({ seq: Number(r.seq), urgent: r.urgent, message: r.message })).sort((a, b) => a.seq - b.seq);
}

test('TC-G4-1 at most 4 urgent in a row while normal items wait (4 : 1)', TAG, async ({ page, request, browser }) => {
  await resetSystem(request);
  const rv = { ctx: undefined as Awaited<ReturnType<typeof loginInNewContext>>['context'] | undefined };
  try {
    await login(page, 'staff1');
    // (1) pause · (2)(3)(4) 10 normal, urgent 01–05, urgent 06–10
    await setDispatcherPaused(request, true);
    const bN = await submitAccepted(page, Array.from({ length: 10 }, (_, i) => `normal ${String(i + 1).padStart(2, '0')}`), false);
    const bU1 = await submitAccepted(page, Array.from({ length: 5 }, (_, i) => `urgent ${String(i + 1).padStart(2, '0')}`), true);
    const bU2 = await submitAccepted(page, Array.from({ length: 5 }, (_, i) => `urgent ${String(i + 6).padStart(2, '0')}`), true);
    note('batches', { normal: bN, urgent1: bU1, urgent2: bU2 });
    // (5) every row data-seq=""
    await page.goto('/results');
    await expect(page.getByTestId('result-row')).toHaveCount(20);
    const seqs = await page.getByTestId('result-row').evaluateAll(els => els.map(e => e.getAttribute('data-seq')));
    expect.soft(seqs.filter(s => s !== ''), 'paused: every data-seq empty').toEqual([]);
    // (6) resume · (7) 20 final
    await setDispatcherPaused(request, false);
    for (const [b, n] of [[bN, 10], [bU1, 5], [bU2, 5]] as const) await waitBatchFinal(page, b, n, 60_000);

    // (8) reviewer1 reads (seq, urgent, message) ordered by seq
    const r = await loginInNewContext(browser, 'reviewer1');
    rv.ctx = r.context;
    await r.page.goto('/results');
    await expect(r.page.getByTestId('result-row')).toHaveCount(20);
    const order = await bySeq(r.page, [bN, bU1, bU2]);
    const pattern = order.map(o => (o.urgent === 'true' ? 'U' : 'N')).join('');
    note('order by seq', order.map(o => `${o.seq}:${o.message}`));
    note('pattern', pattern);
    expect.soft(order.map(o => o.seq), 'data-seq = 1..20').toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect.soft(pattern, 'U/N pattern').toBe('UUUUNUUUUNUUNNNNNNNN');
    const n = (i: number) => `normal ${String(i).padStart(2, '0')}`;
    const u = (i: number) => `urgent ${String(i).padStart(2, '0')}`;
    expect.soft(order.map(o => o.message), 'messages by seq').toEqual([
      u(1), u(2), u(3), u(4), n(1), u(5), u(6), u(7), u(8), n(2), u(9), u(10),
      n(3), n(4), n(5), n(6), n(7), n(8), n(9), n(10),
    ]);
    await highlight(page.getByTestId('results-table'));
    await settle(page);
  } finally {
    await setDispatcherPaused(request, false);
    await closeAll(rv.ctx);
  }
});

test('TC-G4-2 no normal item waiting → any number of urgent in a row', TAG, async ({ page, request }) => {
  await resetSystem(request);
  try {
    await login(page, 'staff1');
    await setDispatcherPaused(request, true);
    const x = ['urgent x1', 'urgent x2', 'urgent x3', 'urgent x4', 'urgent x5'];
    const y = ['urgent y1', 'urgent y2', 'urgent y3'];
    const bx = await submitAccepted(page, x, true);
    const by = await submitAccepted(page, y, true);
    await setDispatcherPaused(request, false);
    await page.goto('/results');
    await waitBatchFinal(page, bx, 5, 60_000);
    await waitBatchFinal(page, by, 3, 60_000);
    const order = await bySeq(page, [bx, by]);
    note('order by seq', order.map(o => `${o.seq}:${o.message}:${o.urgent}`));
    expect.soft(order.map(o => o.seq), 'data-seq 1..8').toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect.soft(order.every(o => o.urgent === 'true'), 'all urgent').toBe(true);
    expect.soft(order.map(o => o.message), 'order x1..x5, y1..y3').toEqual([...x, ...y]);
    await highlight(page.getByTestId('results-table'));
    await settle(page);
  } finally {
    await setDispatcherPaused(request, false);
  }
});

test.describe.serial(() => {
  test('TC-G5-1 fail2 succeeds on attempt 3 · poison ends ERROR · others once', TAG, async ({ page, request }) => {
    await resetSystem(request);
    await login(page, 'staff1');
    const batch = await submitAccepted(page, ['fail2 where is my order', 'poison message', 'where is my order'], false);
    const t0 = Date.now();
    await page.goto('/results');
    await waitBatchFinal(page, batch, 3, 60_000);
    note('final after (s)', (Date.now() - t0) / 1000);
    const rows = await readBatchRows(page, batch);
    note('rows', rows.map(r => ({ item: r.item, message: r.message, status: r.status, attempts: r.attempts })));
    expect.soft([rows[0]?.status, rows[0]?.attempts], 'item 1 fail2 → OK, 3 attempts').toEqual(['OK', '3']);
    expect.soft([rows[1]?.status, rows[1]?.attempts], 'item 2 poison → ERROR, 3 attempts').toEqual(['ERROR', '3']);
    expect.soft([rows[2]?.status, rows[2]?.attempts], 'item 3 → OK, 1 attempt').toEqual(['OK', '1']);
    expect.soft(rows.filter(r => Number(r.attempts) > 3), 'no row with attempts > 3').toEqual([]);
    await highlight(page.getByTestId('results-table'));
    await settle(page);
  });

  test('TC-G5-2 no 4th attempt · an ERROR message can be sent again', TAG, async ({ page, browser }) => {
    test.setTimeout(150_000); // 3 × (send · final · +10 s) + 10 s
    const ad = await loginInNewContext(browser, 'admin1');
    try {
      await login(page, 'staff1');
      await page.goto('/results');
      // (1) wait 10 s, read the poison row again
      const poison = rowByMessage(page, 'poison message');
      await expect(poison).toHaveCount(1);
      await page.waitForTimeout(10_000);
      await expect.soft(poison).toHaveAttribute('data-status', 'ERROR');
      await expect.soft(poison).toHaveAttribute('data-attempts', '3');
      await highlight(poison);

      // (2) log per kind: queue empty → mark log end → send → final + 10 s → only new lines
      async function oneKind(message: string): Promise<{ lines: NginxLine[]; row: Awaited<ReturnType<typeof readBatchRows>>[0] }> {
        await waitPending(ad.page, 0, 30_000);
        const mark = nginxLogSize();
        const b = await submitAccepted(page, [message], false);
        await page.goto('/results');
        await waitFinal(resultRow(page, b, 1), 60_000);
        await page.waitForTimeout(10_000);
        const [row] = await readBatchRows(page, b);
        const lines = nginxLogLines(mark).filter(l => l.uri === '/v1/chat/completions');
        return { lines, row };
      }
      const p = await oneKind('poison message');
      const f = await oneKind('fail2 where is my order');
      const show = (k: { lines: NginxLine[]; row: { status: string; attempts: string; requestId: string } }) => ({
        row: { status: k.row.status, attempts: k.row.attempts, requestId: k.row.requestId },
        log: k.lines.map(l => `${l.requestId}|${l.upstream}|${l.status}`),
      });
      note('poison', show(p));
      note('fail2', show(f));
      expect.soft(p.lines.map(l => l.status), 'poison: new log lines = 500, 500, 500 (no 4th)').toEqual(['500', '500', '500']);
      expect.soft(f.lines.map(l => l.status), 'fail2: new log lines = 500, 500, 200').toEqual(['500', '500', '200']);
      expect.soft([p.row.status, p.row.attempts], 'poison row').toEqual(['ERROR', '3']);
      expect.soft([f.row.status, f.row.attempts], 'fail2 row').toEqual(['OK', '3']);
      for (const [k, kind] of [[p, 'poison'], [f, 'fail2']] as const) {
        expect.soft(new Set(k.lines.map(l => l.requestId)).size, `${kind}: 3 different request ids`).toBe(k.lines.length);
        expect.soft(k.row.requestId, `${kind}: data-request-id = request id of the last log line`).toBe(k.lines.at(-1)?.requestId ?? '');
      }

      // (3) send the ERROR message again → new row on top → ERROR · 3 attempts
      const again = await submitAccepted(page, ['poison message'], false);
      await page.goto('/results');
      const top = page.getByTestId('result-row').first();
      await expect.soft(top, 'new row on top').toHaveAttribute('data-batch', again);
      const st = await waitFinal(resultRow(page, again, 1), 60_000);
      await expect.soft(resultRow(page, again, 1)).toHaveAttribute('data-attempts', '3');
      note('sent again', { batch: again, status: st, attempts: await resultRow(page, again, 1).getAttribute('data-attempts') });
      expect.soft(st, 'sent again → ERROR').toBe('ERROR');
      await highlight(resultRow(page, again, 1));
      await settle(page);
    } finally {
      await closeAll(ad.context);
    }
  });
});

test('TC-TEL-1 telemetry-pending = P (normal QUEUED + PROCESSING only)', TAG, async ({ page, request, browser }) => {
  await resetSystem(request);
  const s1 = await loginInNewContext(browser, 'staff1');
  try {
    await login(page, 'admin1');
    // (1) pause · (2) 10 normal then 5 urgent
    await setDispatcherPaused(request, true);
    const bN = await submitAccepted(s1.page, Array.from({ length: 10 }, (_, i) => `tel normal ${String(i + 1).padStart(2, '0')}`), false);
    const bU = await submitAccepted(s1.page, ['tel urgent 1', 'tel urgent 2', 'tel urgent 3', 'tel urgent 4', 'tel urgent 5'], true);
    note('batches', { normal: bN, urgent: bU });
    // (3) S-PENDING = 10
    const p3 = await readPending(page);
    note('P paused', p3);
    expect.soft(p3, 'paused: telemetry-pending = 10 (urgent not counted)').toBe(10);
    await highlight(page.getByTestId('telemetry-pending'));

    // (4) resume and, while ≥ 1 normal item is PROCESSING, compare P with normal QUEUED+PROCESSING
    const counts = async () => {
      const items = (await apiItems(s1.page)).filter(i => String(i.batch_id) === bN);
      return {
        queued: items.filter(i => i.status === 'QUEUED').length,
        processing: items.filter(i => i.status === 'PROCESSING').length,
      };
    };
    await setDispatcherPaused(request, false);
    const tries: Record<string, unknown>[] = [];
    let matched: Record<string, unknown> | null = null;
    const deadline = Date.now() + 20_000;
    while (!matched && Date.now() < deadline) {
      const a = await counts();
      const p = await apiPending(page);
      const b = await counts();
      const stable = a.queued === b.queued && a.processing === b.processing;
      if (b.processing >= 1 || a.processing >= 1) {
        const snap = { P: p, queued: a.queued, processing: a.processing, stable, after: b };
        tries.push(snap);
        if (stable) matched = snap;
        if (tries.length >= 5 && !matched) break;
      } else if (a.queued === 0 && a.processing === 0) {
        break; // all normal items done, window missed
      }
    }
    note('P while processing (tries)', tries);
    expect(matched, 'caught a stable moment with ≥ 1 normal PROCESSING (≤ 5 tries)').not.toBeNull();
    const m = matched as { P: number; queued: number; processing: number };
    expect.soft(m.P, 'P = normal QUEUED + PROCESSING').toBe(m.queued + m.processing);
    if (m.queued > 0) expect.soft(m.P, 'P is not QUEUED only').not.toBe(m.queued);

    // (5) after 20 s P = 0 · 2 upstream rows
    await page.waitForTimeout(20_000);
    const p5 = await readPending(page);
    await expect(page.getByTestId('upstream-row').first()).toBeVisible();
    const ups = await readUpstreamRows(page);
    note('after 20 s', { P: p5, upstreams: ups });
    expect.soft(p5, 'P after 20 s').toBe(0);
    expect.soft(ups.length, '2 upstream-row').toBe(2);
    expect.soft(ups.map(u => u.upstream.match(/:(\d+)$/)?.[1]).sort(), 'ports 8001 · 8002').toEqual(['8001', '8002']);
    for (const u of ups) {
      expect.soft(u.upstream, 'data-upstream').not.toBe('');
      expect.soft(['up', 'down'], `${u.upstream} data-state`).toContain(u.state);
      expect.soft(u.count, `${u.upstream} data-count integer`).toMatch(/^\d+$/);
    }
    await highlight(page.getByTestId('upstream-table'));
    await settle(page);
  } finally {
    await setDispatcherPaused(request, false);
    await closeAll(s1.context);
  }
});

test.describe.serial(() => {
  test('TC-G6-1 P + n = 199 and 200 → accepted', TAG, async ({ page, request, browser }) => {
    await resetSystem(request);
    await setDispatcherPaused(request, true);
    const ad = await loginInNewContext(browser, 'admin1');
    try {
      await login(page, 'staff1');
      // (1) API 30 × 6 + 19
      const res = await submitApiChunks(page, seq3('g6 fill', 1, 199), false);
      note('fill', res.map(r => `${r.status}:${r.count}`));
      expect.soft(res.map(r => r.status).filter(s => s !== 201 && s !== 200), 'every fill request 200/201').toEqual([]);
      // (2) S-PENDING = 199
      const p2 = await readPending(ad.page);
      expect.soft(p2, 'P after 199').toBe(199);
      // (3) UI 1 line → ok
      await page.goto('/submit');
      const r3 = await submitViaUI(page, ['g6 item 200'], false);
      note('item 200', r3);
      expect.soft(r3.ok, 'g6 item 200 accepted').toBe(true);
      if (r3.ok) {
        await expect.soft(page.getByTestId('submit-ok')).toHaveAttribute('data-count', '1');
        await highlight(page.getByTestId('submit-ok'));
      }
      // (4) S-PENDING = 200
      const p4 = await readPending(ad.page);
      note('P', { after199: p2, after200: p4 });
      expect.soft(p4, 'P after 200').toBe(200);
      await settle(page);
    } finally {
      await closeAll(ad.context); // Dispatcher stays paused for TC-G6-2
    }
  });

  test('TC-G6-2 P + n = 201 → 429 + Retry-After: 60, whole batch rejected', TAG, async ({ page, browser }) => {
    const s1 = await loginInNewContext(browser, 'staff1');
    const ad = await loginInNewContext(browser, 'admin1');
    try {
      // (1) staff1 API → 429 · retry-after 60
      const r1 = await submitApi(s1.page, ['g6 item 201'], false);
      note('staff1 api', r1);
      expect.soft(r1.status, 'status').toBe(429);
      expect.soft(r1.retryAfter, 'retry-after').toBe('60');
      // (2) staff2 UI → submit-error (P counts the whole system)
      await login(page, 'staff2');
      const r2 = await submitViaUI(page, ['g6 u2 item 201'], false);
      note('staff2 ui', r2);
      expect.soft(r2.ok, 'staff2 rejected').toBe(false);
      await expect.soft(page.getByTestId('submit-error')).toBeVisible();
      if (!r2.ok) await highlight(page.getByTestId('submit-error'));
      // (3) P = 200 · no rows
      const p = await readPending(ad.page);
      note('P', p);
      expect.soft(p, 'P stays 200').toBe(200);
      expect.soft((await apiItems(s1.page)).filter(i => i.message === 'g6 item 201'), 'no row g6 item 201').toEqual([]);
      expect.soft((await apiItems(page)).filter(i => i.message === 'g6 u2 item 201'), 'no row g6 u2 item 201').toEqual([]);
      await settle(page);
    } finally {
      await closeAll(s1.context, ad.context);
    }
  });
});

test.describe.serial(() => {
  test('TC-G6-3 P + n = 209 → Retry-After: 120', TAG, async ({ page, request, browser }) => {
    await resetSystem(request);
    await setDispatcherPaused(request, true);
    const ad = await loginInNewContext(browser, 'admin1');
    try {
      await login(page, 'staff1');
      // (1) P = 180
      const fill = await submitApiChunks(page, seq3('g6 fill', 1, 180), false);
      expect.soft(fill.map(r => r.status).filter(s => s !== 201 && s !== 200), 'fill accepted').toEqual([]);
      const over = (n: number) => Array.from({ length: n }, (_, i) => `g6 over ${String(i + 1).padStart(2, '0')}`);
      // (2) 29 → 429 · 120 (3) 28 → 429 · 60 (4) 20 → accepted
      const r2 = await submitApi(page, over(29), false);
      const r3 = await submitApi(page, over(28), false);
      const r4 = await submitApi(page, over(20), false);
      note('answers', { n29: r2, n28: r3, n20: r4 });
      expect.soft([r2.status, r2.retryAfter], '29 lines (P+n=209)').toEqual([429, '120']);
      expect.soft([r3.status, r3.retryAfter], '28 lines (P+n=208)').toEqual([429, '60']);
      expect.soft(r4.status, '20 lines (P+n=200) accepted').toBe(201);
      const p = await readPending(ad.page);
      note('P', p);
      expect.soft(p, 'telemetry-pending').toBe(200);
      // show the evidence on the page of this test
      await page.goto('/results');
      await expect(page.getByTestId('results-count')).toHaveAttribute('data-count', '200');
      await highlight(page.getByTestId('results-count'));
      await settle(page);
    } finally {
      await closeAll(ad.context); // Dispatcher stays paused for TC-G6-4
    }
  });

  test('TC-G6-4 queue full: urgent batch still accepted and not counted in P', TAG, async ({ page, request, browser }) => {
    test.setTimeout(150_000);
    const ad = await loginInNewContext(browser, 'admin1');
    try {
      await login(page, 'staff1');
      // (1) urgent 5 through the UI
      const lines = ['g6 urgent 1', 'g6 urgent 2', 'g6 urgent 3', 'g6 urgent 4', 'g6 urgent 5'];
      const batch = await submitAccepted(page, lines, true);
      await page.goto('/results');
      await expect.soft(batchRows(page, batch)).toHaveCount(5);
      const urg = await batchRows(page, batch).evaluateAll(els => els.map(e => e.getAttribute('data-urgent')));
      expect.soft(urg, '5 rows data-urgent=true').toEqual(Array(5).fill('true'));
      // (2) P still 200
      const p2 = await readPending(ad.page);
      expect.soft(p2, 'P after urgent 5').toBe(200);
      // (3) resume · P reaches 0 ≤ 90 s with nothing left
      const t0 = Date.now();
      await setDispatcherPaused(request, false);
      await waitPending(ad.page, 0, 90_000);
      const drained = (Date.now() - t0) / 1000;
      const pendingLeft = async () => (await apiItems(page)).filter(i => !FINAL_RE.test(i.status)).length;
      await expect.soft.poll(pendingLeft, { timeout: 15_000, message: 'no item left QUEUED/PROCESSING' }).toBe(0);
      note('drain', { P: p2, drainedS: drained, pendingLeft: await pendingLeft() });
      await highlight(ad.page.getByTestId('telemetry-pending'));
      await page.goto('/results');
      await expect(page.getByTestId('result-row').first()).toBeVisible();
      await settle(page);
    } finally {
      await setDispatcherPaused(request, false);
      await closeAll(ad.context);
    }
  });
});
