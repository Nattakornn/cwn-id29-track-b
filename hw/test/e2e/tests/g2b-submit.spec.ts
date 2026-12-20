import { test, expect, type Page } from '@playwright/test';
import {
  STUDENT_TAG, FINAL_RE,
  batchRows, codePoints, highlight, lastUpstream, login, nginxLogLines, note, orderQuestions, prefixed,
  readBatchRows, resetSystem, resultRow, resultsCount, rowByMessage, setDispatcherPaused, settle,
  submitAccepted, submitViaAPI, submitViaUI, waitBatchFinal, waitHealthy,
} from '../helpers';

/**
 * Group 2 · §4.2 batch/item size · §4.3 urgent batches · §4.8 results page, mock mapping, Dispatcher
 * (TEST-PLAN.md §6 `submit.spec`): TC-G1-1..3 · TC-G2-1..5 · TC-G3-1..2 · TC-RES-1 · TC-MOCK-1 · TC-DISP-1
 */

const TAG = { tag: ['@group2'] };

/** Submit that must be rejected: submit-error visible, no submit-ok. */
async function expectRejected(page: Page, lines: string[], urgent: boolean, label: string): Promise<string> {
  const res = await submitViaUI(page, lines, urgent);
  const error = 'error' in res ? res.error : '';
  note(`${label} answer`, res);
  expect.soft(res.ok, `${label}: rejected`).toBe(false);
  await expect.soft(page.getByTestId('submit-error'), `${label}: submit-error`).toBeVisible();
  await expect.soft(page.getByTestId('submit-ok'), `${label}: no submit-ok`).toHaveCount(0);
  if (!res.ok) await highlight(page.getByTestId('submit-error'));
  await settle(page, 700);
  return error;
}

/** After the rejected submit: results-count is still c0 and none of the messages has a row. */
async function expectNothingSaved(page: Page, c0: number, messages: string[]) {
  const c1 = await resultsCount(page);
  note('results-count', { before: c0, after: c1 });
  expect.soft(c1, 'results-count unchanged').toBe(c0);
  for (const m of messages) await expect.soft(rowByMessage(page, m), `no row "${m.slice(0, 30)}"`).toHaveCount(0);
}

test.beforeAll(async ({ request }) => {
  await waitHealthy(request);
});

test('TC-G1-1 batches of 1 and 30 lines are accepted · 1 row per line', TAG, async ({ page, request }) => {
  await resetSystem(request);
  await login(page, 'staff1');
  // (1) 1 line
  const b1 = await submitAccepted(page, ['where is my order'], false);
  // (2) 30 lines · t0 before the form is filled and sent
  const lines = orderQuestions(30);
  const t0 = Date.now();
  const b30 = await submitAccepted(page, lines, false);
  note('batches', { one: b1, thirty: b30 });
  // (3) /results
  await page.goto('/results');
  const one = resultRow(page, b1, 1);
  await expect.soft(one).toHaveCount(1);
  await expect.soft(one).toHaveAttribute('data-unit', 'U1');
  await expect.soft(batchRows(page, b1)).toHaveCount(1);

  const left = Math.max(1_000, 60_000 - (Date.now() - t0));
  let finalAt = 0;
  await waitBatchFinal(page, b30, 30, left)
    .then(() => { finalAt = Date.now(); })
    .catch(e => { note('wait', String(e).slice(0, 200)); });
  const rows = await readBatchRows(page, b30);
  const elapsed = finalAt ? (finalAt - t0) / 1000 : null;
  note('30 lines', { elapsedS: elapsed, statuses: [...new Set(rows.map(r => r.status))] });
  expect.soft(finalAt, 'all 30 final within 60 s of t0 (NFR-05)').toBeGreaterThan(0);
  expect.soft(rows.map(r => r.item), 'data-item = 1..30').toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  expect.soft(rows.map(r => r.message), 'result-message = line').toEqual(lines);
  expect.soft(rows.filter(r => r.status !== 'OK').map(r => `${r.item}:${r.status}`), 'all 30 OK').toEqual([]);
  expect.soft(rows.every(r => r.unit === 'U1'), 'data-unit U1').toBe(true);
  await highlight(page.getByTestId('results-count'));
  await settle(page);
});

test('TC-G1-2 a batch of 31 lines is rejected as a whole', TAG, async ({ page }) => {
  await login(page, 'staff1');
  const c0 = await resultsCount(page);
  await page.goto('/submit');
  await expectRejected(page, orderQuestions(31), false, '31 lines');
  await expectNothingSaved(page, c0, ['order question 31']);
  await settle(page);
});

test('TC-G1-3 an empty textarea is rejected', TAG, async ({ page }) => {
  await login(page, 'staff1');
  const c0 = await resultsCount(page);
  // (1) click send without text
  await page.goto('/submit');
  let posted = 0;
  page.on('request', r => { if (r.url().includes('/api/submit') && r.method() === 'POST') posted++; });
  await page.getByTestId('submit-text').fill('');
  await page.getByTestId('submit-send').click();
  await page.waitForTimeout(1_500);
  const errVisible = await page.getByTestId('submit-error').isVisible();
  note('empty form', { posted, submitError: errVisible, text: errVisible ? await page.getByTestId('submit-error').innerText() : '' });
  expect.soft(posted === 0 || errVisible, 'not sent, or submit-error shown').toBe(true);
  await expect.soft(page.getByTestId('submit-ok')).toHaveCount(0);
  if (errVisible) await highlight(page.getByTestId('submit-error'));
  await settle(page, 700);
  // (2) the same through the API
  const res = await submitViaAPI(page, [''], false);
  note('api empty', { status: res.status(), body: await res.text() });
  expect.soft([400, 422], `POST /api/submit lines='' → ${res.status()}`).toContain(res.status());
  const c1 = await resultsCount(page);
  expect.soft(c1, 'results-count unchanged').toBe(c0);
  await settle(page);
});

test('TC-G2-1 messages of 499 and 500 characters are accepted', TAG, async ({ page }) => {
  await login(page, 'staff1');
  const lines = [codePoints('a', 499), codePoints('a', 500)];
  const batch = await submitAccepted(page, lines, false);
  await page.goto('/results');
  await expect.soft(batchRows(page, batch)).toHaveCount(2);
  await waitBatchFinal(page, batch, 2, 60_000);
  const rows = await readBatchRows(page, batch);
  note('rows', rows.map(r => ({ item: r.item, status: r.status, len: [...r.message].length })));
  expect.soft(rows.map(r => r.status), 'both OK').toEqual(['OK', 'OK']);
  await highlight(resultRow(page, batch, 2));
  await settle(page);
});

test('TC-G2-2 one 501-character line rejects the whole batch', TAG, async ({ page }) => {
  await login(page, 'staff1');
  const c0 = await resultsCount(page);
  await page.goto('/submit');
  await expectRejected(page, ['g2 normal first', codePoints('a', 501), 'g2 normal last'], false, '501 in the middle');
  await expectNothingSaved(page, c0, ['g2 normal first', 'g2 normal last']);
  await settle(page);
});

test('TC-G2-3 the mock prefix is not counted in the 500 limit', TAG, async ({ page }) => {
  await login(page, 'staff1');
  const c0 = await resultsCount(page);
  // (1) prefix + 500 → accepted, OK
  const ok = prefixed('ORDER', 90, 120, codePoints('a', 500));
  expect([...ok].length).toBe(16 + 1 + 500);
  const batch = await submitAccepted(page, [ok], false);
  // (2) prefix + 501 → rejected
  await expectRejected(page, [prefixed('ORDER', 90, 120, codePoints('a', 501))], false, 'prefix + 501');
  await page.goto('/results');
  const row = resultRow(page, batch, 1);
  await expect.soft(row).toHaveAttribute('data-status', 'OK', { timeout: 60_000 });
  const c1 = await resultsCount(page);
  note('results-count', { before: c0, after: c1 });
  expect.soft(c1, 'only the first batch added 1 row').toBe(c0 + 1);
  await highlight(resultRow(page, batch, 1));
  await settle(page);
});

test('TC-G2-4 length is counted in code points after trimming', TAG, async ({ page }) => {
  await login(page, 'staff1');
  // (1) Thai 500 → ok
  const r1 = await submitViaUI(page, [codePoints('ก', 500)], false);
  // (2) 'a' × 500 with 2 spaces on both sides → ok
  const r2 = await submitViaUI(page, ['  ' + codePoints('a', 500) + '  '], false);
  // (3) Thai 501 → rejected
  const r3 = await submitViaUI(page, [codePoints('ก', 501)], false);
  note('answers', { thai500: r1, spaces500: r2, thai501: r3 });
  expect.soft(r1.ok, 'ก × 500 accepted').toBe(true);
  expect.soft(r2.ok, '"  " + a × 500 + "  " accepted').toBe(true);
  expect.soft(r3.ok, 'ก × 501 rejected').toBe(false);
  if (!r3.ok) await highlight(page.getByTestId('submit-error'));
  await settle(page);
});

test('TC-G2-5 an empty or blank line in the middle rejects the whole batch', TAG, async ({ page }) => {
  await login(page, 'staff1');
  const c0 = await resultsCount(page);
  await page.goto('/submit');
  await expectRejected(page, ['g2 blank a', '', 'g2 blank c'], false, 'empty middle line');
  await expectRejected(page, ['g2 space a', '   ', 'g2 space c'], false, 'blank middle line');
  await expectNothingSaved(page, c0, ['g2 blank a', 'g2 space a']);
  await settle(page);
});

test('TC-G3-1 urgent batches of 4 and 5 are accepted · data-urgent="true"', TAG, async ({ page, request }) => {
  await resetSystem(request);
  await login(page, 'staff2');
  const a = ['urgent a1', 'urgent a2', 'urgent a3', 'urgent a4'];
  const b = ['urgent b1', 'urgent b2', 'urgent b3', 'urgent b4', 'urgent b5'];
  const ba = await submitAccepted(page, a, true);
  const bb = await submitAccepted(page, b, true);
  const bn = await submitAccepted(page, ['u2 normal one'], false);
  note('batches', { a: ba, b: bb, normal: bn });
  await page.goto('/results');
  await waitBatchFinal(page, ba, 4, 60_000);
  await waitBatchFinal(page, bb, 5, 60_000);
  await waitBatchFinal(page, bn, 1, 60_000);
  const urgentRows = [...(await readBatchRows(page, ba)), ...(await readBatchRows(page, bb))];
  const normal = await readBatchRows(page, bn);
  note('rows', [...urgentRows, ...normal].map(r => `${r.message}:${r.urgent}:${r.status}`));
  expect.soft(urgentRows.map(r => r.urgent), '9 urgent rows data-urgent=true').toEqual(Array(9).fill('true'));
  expect.soft(normal.map(r => r.urgent), 'u2 normal one data-urgent=false').toEqual(['false']);
  expect.soft([...urgentRows, ...normal].map(r => r.status), 'all OK').toEqual(Array(10).fill('OK'));
  await highlight(page.getByTestId('results-table'));
  await settle(page);
});

test('TC-G3-2 an urgent batch of 6 is rejected as a whole', TAG, async ({ page }) => {
  await login(page, 'staff2');
  const c0 = await resultsCount(page);
  await page.goto('/submit');
  await expectRejected(page, ['urgent c1', 'urgent c2', 'urgent c3', 'urgent c4', 'urgent c5', 'urgent c6'], true, 'urgent 6');
  await expectNothingSaved(page, c0, ['urgent c1']);
  await settle(page);
});

test('TC-RES-1 newest on top · all attributes · updates without reload', TAG, async ({ page, request }) => {
  await resetSystem(request);
  await login(page, 'staff1');
  try {
    // (1) pause · (2)(3) two batches
    await setDispatcherPaused(request, true);
    const bA = await submitAccepted(page, ['res batch A one', 'res batch A two'], false);
    const bB = await submitAccepted(page, ['res batch B one'], false);
    note('batches', { A: bA, B: bB });
    // (4) /results while paused
    await page.goto('/results');
    const rows = page.getByTestId('result-row');
    await expect(rows).toHaveCount(3);
    await expect.soft(rows.first().getByTestId('result-message'), 'first row = res batch B one').toHaveText('res batch B one');
    const attrs = ['data-item', 'data-unit', 'data-urgent', 'data-status', 'data-original-status', 'data-seq',
      'data-attempts', 'data-upstream', 'data-request-id'];
    const queued = await rows.evaluateAll((els, names) => els.map(e => ({
      message: e.querySelector('[data-testid="result-message"]')?.textContent,
      status: e.getAttribute('data-status'), seq: e.getAttribute('data-seq'), attempts: e.getAttribute('data-attempts'),
      missing: names.filter(n => !e.hasAttribute(n)),
    })), attrs);
    note('paused rows', queued);
    for (const r of queued) {
      expect.soft(r.status, `${r.message}: QUEUED`).toBe('QUEUED');
      expect.soft(r.seq, `${r.message}: data-seq=""`).toBe('');
      expect.soft(r.attempts, `${r.message}: data-attempts=0`).toBe('0');
      expect.soft(r.missing, `${r.message}: has every attribute`).toEqual([]);
    }
    await highlight(page.getByTestId('results-table'), '#1b6fe5');
    // (5) resume, no reload (marker survives only if the page is not reloaded)
    await page.evaluate(() => { (window as unknown as { __noReload: number }).__noReload = 1; });
    const t0 = Date.now();
    await setDispatcherPaused(request, false);
    // (6) within 15 s every row OK on the same page
    await expect
      .poll(async () => rows.evaluateAll(els => els.map(e => e.getAttribute('data-status')).join(',')), { timeout: 15_000 })
      .toBe('OK,OK,OK');
    note('all OK after (s)', (Date.now() - t0) / 1000);
    const same = await page.evaluate(() => (window as unknown as { __noReload?: number }).__noReload === 1);
    expect.soft(same, 'page not reloaded').toBe(true);
    for (const batch of [bA, bB]) {
      for (const r of await readBatchRows(page, batch)) {
        expect.soft(r.seq, `${r.message}: data-seq numeric`).toMatch(/^\d+$/);
        expect.soft(r.upstream, `${r.message}: data-upstream`).not.toBe('');
        expect.soft(r.requestId, `${r.message}: data-request-id`).not.toBe('');
        expect.soft(r.category, `${r.message}: result-category`).toBe('ORDER');
        expect.soft(r.intent, `${r.message}: result-intent`).toBe('cancel_order');
        expect.soft(r.conf, `${r.message}: result-conf`).toBe('90');
        expect.soft(r.message, 'result-message shown').not.toBe('');
      }
    }
    note('final rows', [...(await readBatchRows(page, bA)), ...(await readBatchRows(page, bB))]);
    await highlight(page.getByTestId('results-table'));
    await settle(page);
  } finally {
    await setDispatcherPaused(request, false);
  }
});

const MOCK_CATS: [string, string, string][] = [
  ['ACCOUNT', 'create_account', 'OK'], ['ORDER', 'cancel_order', 'OK'], ['REFUND', 'check_refund_policy', 'ALERT'],
  ['CONTACT', 'contact_customer_service', 'OK'], ['INVOICE', 'check_invoice', 'OK'],
  ['PAYMENT', 'check_payment_methods', 'ALERT'], ['FEEDBACK', 'complaint', 'OK'], ['DELIVERY', 'delivery_options', 'OK'],
  ['SHIPPING', 'change_shipping_address', 'OK'], ['SUBSCRIPTION', 'newsletter_subscription', 'OK'],
  ['CANCEL', 'check_cancellation_fee', 'ALERT'],
];

test('TC-MOCK-1 category · intent · confidence · draft length follow the mock prefix (11 categories)', TAG, async ({ page, request }) => {
  await resetSystem(request);
  await login(page, 'staff1');
  const lines = [...MOCK_CATS.map(([c]) => prefixed(c, 88, 35, `mock check ${c.toLowerCase()}`)), 'where is my order'];
  const batch = await submitAccepted(page, lines, false);
  await page.goto('/results');
  await waitBatchFinal(page, batch, 12, 60_000);
  const rows = await readBatchRows(page, batch);
  note('rows', rows.map(r => `${r.item}:${r.category}:${r.intent}:${r.conf}:${r.status}`));
  MOCK_CATS.forEach(([cat, intent, status], i) => {
    const r = rows[i];
    expect.soft(r?.category, `item ${i + 1} category`).toBe(cat);
    expect.soft(r?.intent, `item ${i + 1} intent`).toBe(intent);
    expect.soft(r?.conf, `item ${i + 1} conf`).toBe('88');
    expect.soft(r?.status, `item ${i + 1} (${cat}) status`).toBe(status);
  });
  const last = rows[11];
  expect.soft([last?.category, last?.conf, last?.status], 'item 12 = ORDER · 90 · OK').toEqual(['ORDER', '90', 'OK']);
  await highlight(page.getByTestId('results-table'));
  await settle(page);

  // detail pages of item 1 and 12
  for (const [idx, len] of [[0, 35], [11, 120]] as const) {
    const r = rows[idx];
    await page.goto(`/results/${r.id}`);
    const detail = page.getByTestId('item-detail');
    await expect(detail).toHaveAttribute('data-status', FINAL_RE);
    await expect.soft(page.getByTestId('reply-draft'), `item ${idx + 1} reply length`).toHaveAttribute('data-length', String(len));
    await expect.soft(page.getByTestId('detail-category')).toHaveText(r.category);
    await expect.soft(page.getByTestId('detail-intent')).toHaveText(r.intent);
    await expect.soft(page.getByTestId('detail-conf')).toHaveText(r.conf);
    note(`detail item ${idx + 1}`, {
      length: await page.getByTestId('reply-draft').getAttribute('data-length'),
      category: await page.getByTestId('detail-category').textContent(),
      intent: await page.getByTestId('detail-intent').textContent(),
      conf: await page.getByTestId('detail-conf').textContent(),
    });
    await highlight(page.getByTestId('reply-draft'));
    await settle(page, 700);
  }
});

test('TC-DISP-1 each item stores X-Request-Id and X-Upstream that match the NGINX log', TAG, async ({ page, request }) => {
  await resetSystem(request);
  await login(page, 'staff1');
  const lines = ['disp check 1', 'disp check 2', 'disp check 3', 'disp check 4', 'disp check 5'];
  const batch = await submitAccepted(page, lines, false);
  await page.goto('/results');
  await waitBatchFinal(page, batch, 5, 60_000);
  const rows = await readBatchRows(page, batch);
  expect.soft(rows.map(r => r.status), 'all OK').toEqual(Array(5).fill('OK'));
  const ids = rows.map(r => r.requestId);
  expect.soft(ids.every(Boolean), 'data-request-id not empty').toBe(true);
  expect.soft(new Set(ids).size, 'data-request-id unique').toBe(5);

  // S-NGINX-LOG: one line per request id (give nginx a moment to write)
  await expect.poll(() => ids.filter(id => nginxLogLines().some(l => l.requestId === id)).length, { timeout: 5_000 }).toBe(5);
  const log = nginxLogLines();
  const evidence = [];
  for (const r of rows) {
    const lines2 = log.filter(l => l.requestId === r.requestId);
    evidence.push({ item: r.item, requestId: r.requestId, upstream: r.upstream, attempts: r.attempts, log: lines2.map(l => l.raw) });
    expect.soft(lines2.length, `${r.message}: 1 log line`).toBe(1);
    const l = lines2[0];
    if (!l) continue;
    expect.soft(l.method, 'method').toBe('POST');
    expect.soft(l.uri, 'uri').toBe('/v1/chat/completions');
    expect.soft(l.status, 'status').toBe('200');
    expect.soft(l.raw.endsWith(`|${STUDENT_TAG}`), `ends with |${STUDENT_TAG}`).toBe(true);
    expect.soft(lastUpstream(l.upstream), `${r.message}: last upstream in field 3 = data-upstream`).toBe(r.upstream);
    expect.soft(r.attempts, `${r.message}: data-attempts`).toBe('1');
  }
  note('rows vs nginx log', evidence);
  await highlight(page.getByTestId('results-table'));
  await settle(page);
});
