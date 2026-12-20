import { test, expect } from '@playwright/test';
import {
  FINAL_RE,
  apiItems, closeAll, compose, highlight, lastUpstream, login, loginInNewContext, nginxLogLines, note, portOf,
  readBatchRows, readUpstreamRows, resetSystem, serviceState, settle, submitAccepted, waitBatchFinal,
  waitBatchesFinalApi, waitHealthy,
} from '../helpers';

/**
 * Group 2 · §4.9 load balance and failover (TEST-PLAN.md §6 `infra.spec`, run last):
 * TC-LB-1 · TC-FO-1
 * The test's own `page` is admin1 on /telemetry (the GIF shows upstream rows change);
 * staff1 submits from an extra context with video.
 * TC-FO-1 stops `mock-ai-1` with docker compose and always starts it again in finally.
 */

const TAG = { tag: ['@group2'] };

test.beforeAll(async ({ request }) => {
  await waitHealthy(request);
});

test('TC-LB-1 30 items are spread over 2 upstreams', TAG, async ({ page, request, browser }) => {
  // both mocks running
  const states = { 'mock-ai-0': serviceState('mock-ai-0'), 'mock-ai-1': serviceState('mock-ai-1') };
  note('services', states);
  expect(states, 'mock-ai-0 and mock-ai-1 running').toEqual({ 'mock-ai-0': 'running', 'mock-ai-1': 'running' });
  await resetSystem(request);
  const s1 = await loginInNewContext(browser, 'staff1');
  try {
    await login(page, 'admin1');
    // (1) 30 lines, wait final
    const lines = Array.from({ length: 30 }, (_, i) => `lb ${String(i + 1).padStart(2, '0')}`);
    const batch = await submitAccepted(s1.page, lines, false);
    await s1.page.goto('/results');
    await waitBatchFinal(s1.page, batch, 30, 60_000);
    const rows = await readBatchRows(s1.page, batch);
    expect.soft(rows.filter(r => r.status !== 'OK').map(r => `${r.message}:${r.status}`), 'all 30 OK').toEqual([]);

    // (2) admin1 /telemetry
    await page.goto('/telemetry');
    await expect(page.getByTestId('upstream-row')).toHaveCount(2);
    await expect
      .poll(async () => (await readUpstreamRows(page)).reduce((s, u) => s + Number(u.count), 0), { timeout: 10_000 })
      .toBe(30)
      .catch(() => {});
    const ups = await readUpstreamRows(page);
    note('upstream-row', ups);
    expect.soft(ups.length, '2 upstream rows').toBe(2);
    expect.soft(ups.map(u => Number(u.count) > 0), 'data-count > 0 on both').toEqual([true, true]);
    expect.soft(ups.reduce((s, u) => s + Number(u.count), 0), 'sum of data-count').toBe(30);
    expect.soft(ups.map(u => u.state), 'both up').toEqual(['up', 'up']);
    await highlight(page.getByTestId('upstream-table'));

    // (3) S-NGINX-LOG filtered by the 30 request ids
    const ids = new Set(rows.map(r => r.requestId));
    const log = nginxLogLines().filter(l => ids.has(l.requestId));
    const addrs = [...new Set(log.map(l => lastUpstream(l.upstream)))];
    const perPort = log.reduce<Record<string, number>>((m, l) => {
      const p = portOf(lastUpstream(l.upstream));
      m[p] = (m[p] ?? 0) + 1;
      return m;
    }, {});
    note('nginx log', { lines: log.length, addresses: addrs, perPort });
    expect.soft(log.length, 'one log line per item').toBe(30);
    expect.soft(addrs.length, '2 different addresses in field 3').toBe(2);
    expect.soft(addrs.map(portOf).sort(), 'ports 8001 and 8002').toEqual(['8001', '8002']);
    await settle(page);
  } finally {
    await closeAll(s1.context);
  }
});

test('TC-FO-1 mock-ai-1 stopped: 20 items all final, no ERROR, within 60 s', TAG, async ({ page, request, browser }) => {
  test.setTimeout(150_000);
  const started = Date.now();
  await resetSystem(request);
  const s1 = await loginInNewContext(browser, 'staff1');
  const cleanup: Record<string, unknown> = {};
  try {
    await login(page, 'admin1');
    // (1) stop mock-ai-1 · (2) wait 10 s
    compose(['stop', 'mock-ai-1'], 60_000);
    note('mock-ai-1 after stop', serviceState('mock-ai-1'));
    await page.waitForTimeout(10_000);

    // (3) 20 lines · t0 before the form is filled and sent
    const lines = Array.from({ length: 20 }, (_, i) => `fo ${String(i + 1).padStart(2, '0')}`);
    const t0 = Date.now();
    const batch = await submitAccepted(s1.page, lines, false);
    await s1.page.goto('/results');

    // (4) record when each item is first seen final (API every 500 ms), up to 75 s from t0
    const seenAt = new Map<string, number>();
    let items = [] as Awaited<ReturnType<typeof apiItems>>;
    while (Date.now() - t0 < 75_000) {
      items = (await apiItems(s1.page)).filter(i => String(i.batch_id) === batch);
      for (const i of items) if (FINAL_RE.test(i.status) && !seenAt.has(String(i.id))) seenAt.set(String(i.id), Date.now() - t0);
      if (items.length === 20 && seenAt.size === 20) break;
      await page.waitForTimeout(500);
    }
    const slowestS = seenAt.size ? Math.max(...seenAt.values()) / 1000 : null;
    const server = items
      .filter(i => i.finished_at)
      .map(i => (Date.parse(i.finished_at as string) - Date.parse(i.received_at)) / 1000);
    const statuses = items.reduce<Record<string, number>>((m, i) => ({ ...m, [i.status]: (m[i.status] ?? 0) + 1 }), {});
    const maxAttempts = Math.max(0, ...items.map(i => i.attempts));
    const v16 = items.length === 20 && seenAt.size === 20 && !items.some(i => i.status === 'ERROR');
    note('failover', {
      final: seenAt.size, statuses, maxAttempts, slowestS,
      serverSlowestS: server.length ? Math.max(...server) : null,
      slowItems: [...seenAt.entries()].filter(([, ms]) => ms > 10_000).map(([id, ms]) => ({ id, s: ms / 1000 })),
      v16Layer: v16 ? 'pass (20 final, no ERROR)' : 'fail',
      ceiling60s: slowestS !== null && slowestS <= 60 && seenAt.size === 20 ? 'pass' : 'fail',
      timeNote: slowestS !== null && slowestS > 30 && slowestS <= 60 ? 'slow 30–60 s (time observation, S-01)' : '',
    });
    const rows = await readBatchRows(s1.page, batch);
    note('rows', rows.map(r => `${r.message}:${r.status}:${r.attempts}:${r.upstream}`));

    expect.soft(seenAt.size, '20 items final').toBe(20);
    expect.soft(items.filter(i => i.status !== 'OK').map(i => `${i.message}:${i.status}`), 'none ERROR (all OK)').toEqual([]);
    expect.soft(maxAttempts, 'data-attempts ≤ 3').toBeLessThanOrEqual(3);
    expect.soft(slowestS ?? 999, 'slowest item final within 60 s of t0').toBeLessThanOrEqual(60);

    // (5) admin1 /telemetry: :8001 up · :8002 down if the system shows it (observation only)
    await page.goto('/telemetry');
    await expect(page.getByTestId('upstream-row').first()).toBeVisible();
    await page.waitForTimeout(2_500);
    const ups = await readUpstreamRows(page);
    const p8001 = ups.find(u => portOf(u.upstream) === '8001');
    const p8002 = ups.find(u => portOf(u.upstream) === '8002');
    note('upstream-row while mock-ai-1 stopped', { rows: ups, observation8002: p8002?.state === 'down' ? 'down (shown)' : `still ${p8002?.state ?? 'missing'} (observation, not a failure)` });
    expect.soft(p8001?.state, ':8001 up').toBe('up');
    await highlight(page.getByTestId('upstream-table'));
    await settle(page);
  } finally {
    // (6) start mock-ai-1 again and check readiness even if the case failed
    try {
      compose(['start', 'mock-ai-1'], 60_000);
    } catch (e) {
      cleanup.startError = String(e).slice(0, 300);
    }
    await page.waitForTimeout(15_000).catch(() => {});
    cleanup.service = serviceState('mock-ai-1');
    const health = await request.get('/api/health').then(r => r.status()).catch(() => 0);
    cleanup.health = health;
    // readiness of both upstreams: probe batches until one item is answered by :8002 (NGINX keeps a
    // failed server out for fail_timeout=30s), bounded by the time left in this test
    try {
      const probes: string[] = [];
      const until = Date.now() + Math.min(45_000, test.info().timeout - (Date.now() - started) - 20_000);
      let back = false;
      for (let n = 1; !back && Date.now() < until; n++) {
        const probe = await submitAccepted(s1.page, Array.from({ length: 4 }, (_, i) => `fo probe ${n}.${i + 1}`), false);
        const done = await waitBatchesFinalApi(s1.page, [probe], 4, 30_000);
        probes.push(...done.map(i => `${i.status}@${portOf(i.upstream ?? '')}`));
        back = done.some(i => i.status === 'OK' && portOf(i.upstream ?? '') === '8002');
        if (!back) await page.waitForTimeout(3_000);
      }
      cleanup.probe = probes;
      cleanup.mockAi1Answering = back;
      await page.goto('/telemetry');
      await page.waitForTimeout(2_500);
      cleanup.upstreams = await readUpstreamRows(page);
    } catch (e) {
      cleanup.probeError = String(e).slice(0, 300);
    }
    if (cleanup.mockAi1Answering !== true) console.warn('[TC-FO-1 cleanup] mock-ai-1 (:8002) did not answer a probe yet', cleanup);
    note('cleanup', cleanup);
    await closeAll(s1.context);
    expect(cleanup.service, 'cleanup: mock-ai-1 running again').toBe('running');
    expect(cleanup.health, 'cleanup: /api/health 200').toBe(200);
  }
});
