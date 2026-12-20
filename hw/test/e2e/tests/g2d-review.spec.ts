import fs from 'node:fs';
import { test, expect, type Browser, type Page } from '@playwright/test';
import {
  apiPending, bangkokDate, closeAll, compose, highlight, login, loginInNewContext, note, overrideViaUI,
  readReportRow, reportMsg, reportRow, resetSystem, resultRow, sReport, seq3, setDispatcherPaused, settle,
  submitAccepted, submitApi, waitBatchesFinalApi, waitHealthy, type ReportData,
} from '../helpers';

/**
 * Group 2 · §4.6 override · §4.7 report, red line, CSV · TC-RES-2 (TEST-PLAN.md §6 `review-report.spec`):
 * TC-G8-1 → TC-G8-2 · TC-G8-3 · TC-G8-4 · TC-G8-5 · TC-G9-1 → TC-G9-3 → TC-G11-1 · TC-G9-2 ·
 * TC-G10-1 → TC-G10-2 → TC-G10-3 · TC-RES-2
 * The test's own `page` is reviewer1 (override dialog / report) · staff/admin use extra contexts with video.
 * Do not run between 23:55 and 00:05 Asia/Bangkok (TEST-PLAN.md R-4).
 */

const TAG = { tag: ['@group2'] };
const WRONG = ['[[ORDER:59:120]] wrong label one', '[[ORDER:59:120]] wrong label two', '[[ORDER:59:120]] wrong label three'];

test.beforeAll(async ({ request }) => {
  await waitHealthy(request);
});
test.afterAll(async ({ request }) => {
  await setDispatcherPaused(request, false);
});

/**
 * PRE-OVR: S-RESET · staff1 sends the 3 "wrong label" lines · all WARN · reviewer1 (page, already logged in) on /results.
 * Returns the batch id; rows are data-item 1 (one) · 2 (two) · 3 (three).
 */
async function preOvr(page: Page, browser: Browser, request: import('@playwright/test').APIRequestContext): Promise<string> {
  await resetSystem(request);
  const s1 = await loginInNewContext(browser, 'staff1');
  try {
    const batch = await submitAccepted(s1.page, WRONG, false);
    const items = await waitBatchesFinalApi(s1.page, [batch], 3, 60_000);
    expect(items.map(i => i.status), 'PRE-OVR: all 3 WARN').toEqual(['WARN', 'WARN', 'WARN']);
    note('PRE-OVR batch', batch);
    await page.goto('/results'); // page is reviewer1 (logged in by the test)
    await expect(resultRow(page, batch, 3)).toHaveAttribute('data-status', 'WARN');
    return batch;
  } finally {
    await closeAll(s1.context);
  }
}

async function expectRow(page: Page, batch: string, item: number, status: string, original: string, label: string) {
  const row = resultRow(page, batch, item);
  await expect.soft(row, `${label}: data-status`).toHaveAttribute('data-status', status);
  await expect.soft(row, `${label}: data-original-status`).toHaveAttribute('data-original-status', original);
}

test.describe.serial(() => {
  let batch = '';

  test('TC-G8-1 a 9-character reason is refused', TAG, async ({ page, browser, request }) => {
    await login(page, 'reviewer1');
    batch = await preOvr(page, browser, request);
    const one = resultRow(page, batch, 1);
    const dialog = page.getByTestId('override-dialog');
    const error = page.getByTestId('override-error');
    // (1) 9 characters
    const a1 = await overrideViaUI(page, one, 'OK', '123456789');
    await expect.soft(error, '(1) override-error').toBeVisible();
    await expect.soft(dialog, '(1) dialog still open').toBeVisible();
    await highlight(error);
    await settle(page, 700);
    // (2) same dialog: 9 characters after trim
    const a2 = await overrideViaUI(page, one, 'OK', '  123456789  ', false);
    await expect.soft(error, '(2) override-error').toBeVisible();
    await expect.soft(dialog, '(2) dialog still open').toBeVisible();
    note('answers', { nine: a1, nineWithSpaces: a2, error: await error.textContent().catch(() => null) });
    expect.soft(a1.http, '(1) HTTP').toBeGreaterThanOrEqual(400);
    expect.soft(a2.http, '(2) HTTP').toBeGreaterThanOrEqual(400);
    // (3) row unchanged
    await expectRow(page, batch, 1, 'WARN', 'WARN', '(3) row one');
    await settle(page, 700);
    // (4) cancel and wait for the dialog to close
    await page.getByTestId('override-cancel').click();
    await expect(dialog).toBeHidden();
    await expectRow(page, batch, 1, 'WARN', 'WARN', '(4) row one after cancel');
    await settle(page);
  });

  test('TC-G8-2 a 10-character reason is accepted · original label kept', TAG, async ({ page, browser }) => {
    expect(batch, 'PRE-OVR from TC-G8-1').not.toBe('');
    await login(page, 'reviewer1');
    await page.goto('/results');
    const dialog = page.getByTestId('override-dialog');
    if (await dialog.isVisible()) {
      const cancel = page.getByTestId('override-cancel');
      if (await cancel.count()) await cancel.click(); else await page.reload();
      await expect(dialog).toBeHidden();
    }
    const one = resultRow(page, batch, 1);
    await expect(one).toHaveAttribute('data-status', 'WARN');
    const a = await overrideViaUI(page, one, 'OK', '1234567890');
    note('answer', a);
    expect.soft(a.http, 'HTTP').toBe(200);
    await expect.soft(dialog, 'dialog closed').toBeHidden();
    await expect.soft(page.getByTestId('override-error')).toHaveCount(0);
    await expectRow(page, batch, 1, 'OK', 'WARN', 'reviewer1 row one');
    await highlight(one);
    await settle(page, 700);
    // staff1 sees the same
    const s1 = await loginInNewContext(browser, 'staff1');
    try {
      await s1.page.goto('/results');
      await expectRow(s1.page, batch, 1, 'OK', 'WARN', 'staff1 row one');
      await highlight(resultRow(s1.page, batch, 1));
      await settle(s1.page, 700);
    } finally {
      await closeAll(s1.context);
    }
    await settle(page);
  });
});

test('TC-G8-3 11-character and Thai reasons are accepted', TAG, async ({ page, browser, request }) => {
  await login(page, 'reviewer1');
  const batch = await preOvr(page, browser, request);
  const a1 = await overrideViaUI(page, resultRow(page, batch, 2), 'ALERT', '12345678901');
  await expect.soft(page.getByTestId('override-dialog')).toBeHidden();
  await expectRow(page, batch, 2, 'ALERT', 'WARN', 'row two');
  const thai = 'จัดหมวดผิดจริง';
  expect([...thai].length).toBe(14);
  const a2 = await overrideViaUI(page, resultRow(page, batch, 3), 'OK', thai);
  await expect.soft(page.getByTestId('override-dialog')).toBeHidden();
  await expectRow(page, batch, 3, 'OK', 'WARN', 'row three');
  note('answers', { eleven: a1, thai: a2 });
  expect.soft([a1.http, a2.http], 'HTTP').toEqual([200, 200]);
  await highlight(page.getByTestId('results-table'));
  await settle(page);
});

test('TC-G8-4 only the reviewer can override · unfinished rows cannot be overridden', TAG, async ({ page, browser, request }) => {
  await login(page, 'reviewer1');
  const batch = await preOvr(page, browser, request);
  const s1 = await loginInNewContext(browser, 'staff1');
  const ad = await loginInNewContext(browser, 'admin1');
  try {
    // (1) staff1 has no override-open
    await s1.page.goto('/results');
    await expect(resultRow(s1.page, batch, 1)).toBeVisible();
    const n = await s1.page.getByTestId('override-open').count();
    note('staff1 override-open count', n);
    expect.soft(n, 'staff1 override-open').toBe(0);
    // (2) staff1 · admin1 API → 403 · row unchanged
    const id = (await resultRow(page, batch, 1).getAttribute('data-id')) ?? '';
    const data = { itemId: id, item_id: id, status: 'ALERT', reason: 'not allowed role try' };
    const r1 = await s1.page.request.post('/api/override', { data });
    const r2 = await ad.page.request.post('/api/override', { data });
    note('api', { staff1: r1.status(), admin1: r2.status() });
    expect.soft(r1.status(), 'staff1 POST /api/override').toBe(403);
    expect.soft(r2.status(), 'admin1 POST /api/override').toBe(403);
    await page.reload();
    await expectRow(page, batch, 1, 'WARN', 'WARN', 'row one unchanged');
    // (3) paused: a QUEUED row has override-open disabled
    await setDispatcherPaused(request, true);
    const q = await submitAccepted(s1.page, ['override queued item'], false);
    const qRow = resultRow(page, q, 1);
    await expect(qRow).toBeVisible({ timeout: 10_000 });
    await expect.soft(qRow).toHaveAttribute('data-status', 'QUEUED');
    await expect.soft(qRow.getByTestId('override-open'), 'override-open disabled on QUEUED').toBeDisabled();
    note('queued row', { status: await qRow.getAttribute('data-status'), disabled: await qRow.getByTestId('override-open').isDisabled() });
    await highlight(qRow);
    await settle(page);
  } finally {
    // (4)
    await setDispatcherPaused(request, false);
    await closeAll(s1.context, ad.context);
  }
});

test('TC-G8-5 repeated overrides append history with user · time · reason', TAG, async ({ page, browser, request }) => {
  await login(page, 'reviewer1');
  const batch = await preOvr(page, browser, request);
  const one = resultRow(page, batch, 1);
  const id = (await one.getAttribute('data-id')) ?? '';
  const steps: [string, string][] = [['OK', 'first review pass'], ['ALERT', 'second review pass'], ['OK', 'third review pass']];
  for (const [st, reason] of steps) {
    const a = await overrideViaUI(page, one, st, reason);
    expect.soft(a.http, `${st} · ${reason}`).toBe(200);
    await expect(page.getByTestId('override-dialog')).toBeHidden();
    await expectRow(page, batch, 1, st, 'WARN', `after "${reason}"`);
    await settle(page, 500);
  }
  await highlight(one);
  // (2) read-only DB query of TEST-PLAN.md TC-G8-5
  const sql = `select o.old_status,o.new_status,u.username,o.reason,o.created_at from overrides o join users u on u.id=o.user_id where o.item_id=${Number(id)} order by o.id`;
  const out = compose(['exec', '-T', 'db', 'psql', '-U', 'supporttriage', '-d', 'supporttriage', '-At', '-c', sql]).trim();
  note('overrides', out);
  await test.info().attach('overrides.txt', { body: `${sql}\n\n${out}\n`, contentType: 'text/plain' });
  const rows = out.split('\n').filter(Boolean).map(l => l.split('|'));
  expect.soft(rows.map(r => `${r[0]}→${r[1]}`), 'history').toEqual(['WARN→OK', 'OK→ALERT', 'ALERT→OK']);
  expect.soft(rows.map(r => r[2]), 'user').toEqual(['reviewer1', 'reviewer1', 'reviewer1']);
  expect.soft(rows.map(r => r[3]), 'reasons').toEqual(steps.map(s => s[1]));
  const times = rows.map(r => r[4] ?? '');
  expect.soft(times.every(t => t !== ''), 'created_at not empty').toBe(true);
  const ms = times.map(t => Date.parse(t.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00')));
  expect.soft(ms.every(Number.isFinite), 'created_at parses').toBe(true);
  expect.soft(ms.every((v, i) => i === 0 || v > ms[i - 1]), 'created_at increasing').toBe(true);
  await settle(page);
});

// ---------- §4.7 report ----------

function expectReport(r: ReportData, want: Partial<ReportData>, label: string) {
  for (const [k, v] of Object.entries(want)) expect.soft(r[k as keyof ReportData], `${label} ${k}`).toBe(v);
}

test.describe.serial(() => {
  let u2Batch = '';

  test('TC-G9-1 OK rate 66.7 and half-up rounding 6.3 · INVALID not counted', TAG, async ({ page, browser, request }) => {
    await resetSystem(request);
    const s1 = await loginInNewContext(browser, 'staff1');
    const s2 = await loginInNewContext(browser, 'staff2');
    try {
      await login(page, 'reviewer1');
      // (1) staff2: OK 2 · WARN 1 · INVALID 1 (WARN = item 3)
      u2Batch = await submitAccepted(s2.page, [reportMsg.ok(1), reportMsg.ok(2), reportMsg.warn(1), reportMsg.invalid()], false);
      // (2) staff1: OK 1 · WARN 15
      const u1Batch = await submitAccepted(s1.page, [reportMsg.ok(1), ...Array.from({ length: 15 }, (_, i) => reportMsg.warn(i + 1))], false);
      note('batches', { U1: u1Batch, U2: u2Batch });
      // (3) all final
      await waitBatchesFinalApi(s2.page, [u2Batch], 4, 60_000);
      await waitBatchesFinalApi(s1.page, [u1Batch], 16, 60_000);
      // (4) S-REPORT
      await page.goto('/report');
      const u2 = await sReport(page, 'U2', 4);
      const u1 = await sReport(page, 'U1', 16);
      note('report', { U2: u2, U1: u1 });
      expectReport(u2, { okRate: '66.7', alert: 'none', total: '4', nOk: '2', nWarn: '1', nInvalid: '1' }, 'U2');
      expectReport(u1, { okRate: '6.3', alert: 'red', total: '16' }, 'U1');
      await highlight(page.getByTestId('report-table'));
      await settle(page);
    } finally {
      await closeAll(s1.context, s2.context);
    }
  });

  test('TC-G9-3 OK rate follows the override (66.7 → 100.0)', TAG, async ({ page }) => {
    expect(u2Batch, 'U2 batch from TC-G9-1').not.toBe('');
    await login(page, 'reviewer1');
    await page.goto('/results');
    const warnRow = resultRow(page, u2Batch, 3);
    await expect(warnRow).toHaveAttribute('data-status', 'WARN');
    const a = await overrideViaUI(page, warnRow, 'OK', 'reviewed and correct');
    expect.soft(a.http, 'override HTTP').toBe(200);
    await expect(warnRow).toHaveAttribute('data-status', 'OK');
    await settle(page, 700);
    await page.goto('/report');
    const row = reportRow(page, 'U2');
    await expect(row).toHaveAttribute('data-ok-rate', '100.0', { timeout: 15_000 }).catch(() => {});
    const u2 = await readReportRow(row);
    note('report U2', u2);
    expectReport(u2, { okRate: '100.0', nOk: '3', nWarn: '0', total: '4', alert: 'none' }, 'U2');
    await highlight(row);
    await settle(page);
  });

  test('TC-G11-1 CSV columns and numbers match report-row', TAG, async ({ page }) => {
    await login(page, 'reviewer1');
    await page.goto('/report');
    await expect(page.getByTestId('report-row').first()).toBeVisible();
    await page.waitForTimeout(2_500); // one more poll so the table is current
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-export-csv').click()]);
    const file = await dl.path();
    const csv = fs.readFileSync(file, 'utf8');
    await test.info().attach(dl.suggestedFilename() || 'report.csv', { body: csv, contentType: 'text/csv' });
    const lines = csv.split(/\r?\n/);
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    const date = await page.getByTestId('report-date').inputValue();
    const rows = await page.getByTestId('report-row').evaluateAll(els => els.map(el => {
      const a = (n: string) => el.getAttribute(n) ?? '';
      return { unit: a('data-unit'), cols: [a('data-total'), a('data-n-ok'), a('data-n-warn'), a('data-n-alert'), a('data-n-invalid'), a('data-n-error'), a('data-ok-rate')] };
    }));
    note('csv', { file: dl.suggestedFilename(), lines, date, reportRows: rows });
    expect.soft(lines[0], 'header').toBe('date,unit,total,ok,warn,alert,invalid,error,ok_rate');
    const data = lines.slice(1).map(l => l.split(','));
    expect.soft(data.length, 'data rows = report-row count').toBe(rows.length);
    for (const d of data) {
      expect.soft(d[0], `${d[1]} date`).toBe(date);
      const r = rows.find(x => x.unit === d[1]);
      expect.soft(r, `report-row for ${d[1]}`).toBeTruthy();
      if (r) expect.soft(d.slice(2), `${d[1]} numbers`).toEqual(r.cols);
    }
    await highlight(page.getByTestId('report-export-csv'));
    await settle(page);
  });
});

test('TC-G9-2 divisor 0 → NA · default date = today in Asia/Bangkok', TAG, async ({ page, browser, request }) => {
  await resetSystem(request);
  const s1 = await loginInNewContext(browser, 'staff1');
  try {
    await login(page, 'reviewer1');
    // (1) INVALID 1 · ERROR 1
    const b = await submitAccepted(s1.page, [reportMsg.invalid(), reportMsg.error(1)], false);
    const items = await waitBatchesFinalApi(s1.page, [b], 2, 60_000);
    note('items', items.map(i => i.status));
    // (2) report
    await page.goto('/report');
    const u1 = await sReport(page, 'U1', 2);
    const u2row = reportRow(page, 'U2');
    const u2 = (await u2row.count()) ? await readReportRow(u2row) : null;
    note('report today', { U1: u1, U2: u2 });
    expectReport(u1, { okRate: 'NA', total: '2', nInvalid: '1', nError: '1' }, 'U1');
    expect.soft(u2, 'U2 row present').not.toBeNull();
    if (u2) expectReport(u2, { total: '0', okRate: 'NA' }, 'U2');
    // (3) default date = today (Asia/Bangkok)
    const today = bangkokDate(0);
    const value = await page.getByTestId('report-date').inputValue();
    note('report-date', { value, todayBangkok: today });
    expect.soft(value, 'report-date default').toBe(today);
    await highlight(page.getByTestId('report-table'));
    await settle(page, 700);
    // (4) yesterday → every row 0 · NA
    const yesterday = bangkokDate(-1);
    await page.getByTestId('report-date').fill(yesterday);
    const rows = page.getByTestId('report-row');
    await expect.poll(async () => rows.evaluateAll(els => els.map(e => e.getAttribute('data-date')).join(',')), { timeout: 10_000 })
      .toMatch(new RegExp(`^(${yesterday})?(,${yesterday})*$`));
    const all = await rows.evaluateAll(els => els.map(e => ({
      unit: e.getAttribute('data-unit'), date: e.getAttribute('data-date'), total: e.getAttribute('data-total'),
      okRate: e.getAttribute('data-ok-rate'), alert: e.getAttribute('data-alert'),
    })));
    note('report yesterday (data-alert recorded, not asserted)', { date: yesterday, rows: all });
    for (const r of all) {
      expect.soft(r.total, `${r.unit} total yesterday`).toBe('0');
      expect.soft(r.okRate, `${r.unit} ok-rate yesterday`).toBe('NA');
    }
    await highlight(page.getByTestId('report-table'));
    await settle(page);
  } finally {
    await closeAll(s1.context);
  }
});

test.describe.serial(() => {
  test('TC-G10-1 59.9 → red', TAG, async ({ page, browser, request }) => {
    test.setTimeout(150_000);
    await resetSystem(request);
    const s1 = await loginInNewContext(browser, 'staff1');
    const s2 = await loginInNewContext(browser, 'staff2');
    try {
      await login(page, 'reviewer1');
      await page.goto('/report');
      // (1) staff1 API: OK 82 + WARN 55 (≤ 30 per batch)
      const u1Lines = [...Array.from({ length: 82 }, (_, i) => reportMsg.ok(i + 1)), ...Array.from({ length: 55 }, (_, i) => reportMsg.warn(i + 1))];
      const batches: string[] = [];
      for (let i = 0; i < u1Lines.length; i += 30) {
        const r = await submitApi(s1.page, u1Lines.slice(i, i + 30), false);
        expect(r.status, `U1 batch ${i / 30 + 1}`).toBe(201);
        batches.push(r.batchId);
      }
      // (2) staff2 UI: OK 3 + WARN 2
      const u2 = await submitAccepted(s2.page, [reportMsg.ok(1), reportMsg.ok(2), reportMsg.ok(3), reportMsg.warn(1), reportMsg.warn(2)], false);
      note('batches', { U1: batches, U2: u2 });
      // (3) all final ≤ 90 s
      const t0 = Date.now();
      await waitBatchesFinalApi(s1.page, batches, 137, 90_000);
      await waitBatchesFinalApi(s2.page, [u2], 5, Math.max(5_000, 90_000 - (Date.now() - t0)));
      note('final after (s)', (Date.now() - t0) / 1000);
      // (4) S-REPORT U1
      const u1 = await sReport(page, 'U1', 137);
      note('report U1', u1);
      expectReport(u1, { okRate: '59.9', alert: 'red', nOk: '82', nWarn: '55', total: '137' }, 'U1');
      await highlight(reportRow(page, 'U1'));
      await settle(page);
    } finally {
      await closeAll(s1.context, s2.context);
    }
  });

  test('TC-G10-2 60.0 → not red', TAG, async ({ page }) => {
    await login(page, 'reviewer1');
    await page.goto('/report');
    const u2 = await sReport(page, 'U2', 5);
    note('report U2', u2);
    expectReport(u2, { okRate: '60.0', alert: 'none' }, 'U2');
    await highlight(reportRow(page, 'U2'));
    await settle(page);
  });

  test('TC-G10-3 60.1 → not red', TAG, async ({ page, browser }) => {
    const s1 = await loginInNewContext(browser, 'staff1');
    try {
      await login(page, 'reviewer1');
      const b = await submitAccepted(s1.page, ['where is my order 083'], false);
      const [item] = await waitBatchesFinalApi(s1.page, [b], 1, 60_000);
      expect.soft(item.status, 'where is my order 083 → OK').toBe('OK');
      await page.goto('/report');
      const u1 = await sReport(page, 'U1', 138);
      note('report U1', u1);
      expectReport(u1, { okRate: '60.1', alert: 'none', total: '138' }, 'U1');
      await highlight(reportRow(page, 'U1'));
      await settle(page);
    } finally {
      await closeAll(s1.context);
    }
  });
});

test('TC-RES-2 ≥ 300 rows on one page, no paging', TAG, async ({ page, browser, request }) => {
  test.setTimeout(300_000);
  await resetSystem(request);
  const s1 = await loginInNewContext(browser, 'staff1');
  const ad = await loginInNewContext(browser, 'admin1');
  try {
    await login(page, 'reviewer1');
    // (1) API 30 × 10 · on 429 wait until P ≤ 170, then send the same batch again
    const lines = seq3('bulk', 1, 300);
    const batches: string[] = [];
    const waits: Record<string, unknown>[] = [];
    for (let i = 0; i < lines.length; i += 30) {
      for (;;) {
        const r = await submitApi(s1.page, lines.slice(i, i + 30), false);
        if (r.status === 201) { batches.push(r.batchId); break; }
        expect(r.status, `bulk batch ${i / 30 + 1}`).toBe(429);
        const t = Date.now();
        await expect.poll(() => apiPending(ad.page), { timeout: 60_000, intervals: [500] }).toBeLessThanOrEqual(170);
        waits.push({ batch: i / 30 + 1, retryAfter: r.retryAfter, waitedS: (Date.now() - t) / 1000 });
      }
    }
    note('submit', { batches: batches.length, waits });
    // (2) all final ≤ 120 s
    const t0 = Date.now();
    await waitBatchesFinalApi(s1.page, batches, 300, 120_000);
    note('final after (s)', (Date.now() - t0) / 1000);
    // (3) reviewer1 and staff1 /results
    for (const [p, who] of [[s1.page, 'staff1'], [page, 'reviewer1']] as const) {
      await p.goto('/results');
      const rows = p.getByTestId('result-row');
      await expect.soft(rows, `${who}: 300 rows`).toHaveCount(300, { timeout: 15_000 });
      await expect.soft(p.getByTestId('results-count'), `${who}: results-count`).toHaveAttribute('data-count', '300');
      const paging = p.getByRole('button', { name: /^(next|ถัดไป|หน้า 2)$/i }).or(p.getByRole('link', { name: /^(next|ถัดไป|หน้า 2)$/i }));
      await expect.soft(paging, `${who}: no paging control`).toHaveCount(0);
      await expect.soft(p.getByText(/^(Next|ถัดไป|หน้า 2)$/), `${who}: no paging text`).toHaveCount(0);
      await expect.soft(rows.first().getByTestId('result-message'), `${who}: first row`).toHaveText('bulk 300');
      note(`${who} rows`, { count: await rows.count(), first: await rows.first().getByTestId('result-message').textContent() });
    }
    await highlight(page.getByTestId('results-count'));
    await page.getByTestId('result-row').last().scrollIntoViewIfNeeded();
    await settle(page, 700);
    await page.getByTestId('results-count').scrollIntoViewIfNeeded();
    await settle(page);
  } finally {
    await closeAll(s1.context, ad.context);
  }
});

