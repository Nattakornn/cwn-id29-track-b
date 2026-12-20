import { test, expect, type Page } from '@playwright/test';
import {
  RULE_CASES, SSE_REPLY_LENGTH, SSE_TEXT,
  highlight, login, readRow, resetSystem, resultRow, setDispatcherPaused,
  submitAccepted, waitFinal, waitHealthy, type RuleCase,
} from '../helpers';

/**
 * Group 1 · rules R1–R4, boundaries, G7 priority and SSE (TEST-PLAN.md §3).
 * 18 minimum cases of problem.md §9 (tag @minimum) + TC-R4-5 · TC-PRI-3.
 *
 * PRE-G1: system up · /api/health ok · BUG_MODE=0 · S-RESET once before the group ·
 * staff1 logged in (each test logs in through the UI so its video starts clean).
 * Each case = 1 batch of 1 line, so each test has its own video for the GIF.
 */

/** Hold the last frame a moment so the video/GIF ends on the checked state. */
const settle = (page: Page) => page.waitForTimeout(1_000);

function note(type: string, value: unknown) {
  test.info().annotations.push({ type, description: typeof value === 'string' ? value : JSON.stringify(value) });
}

/** ST-RULE steps (1)–(5) and, for R3, step (6) on /results/<id>. */
async function runRuleCase(page: Page, tc: RuleCase) {
  await login(page, 'staff1');

  // (1) S-SUBMIT([text], false) → submit-ok[data-count="1"]
  const batchId = await submitAccepted(page, [tc.text], false);
  note('batch', batchId);

  // (2) goto /results · (3) row data-batch=<batch> data-item="1"
  await page.goto('/results');
  const row = resultRow(page, batchId, 1);
  await expect(row).toHaveCount(1);

  // (4) S-WAIT-FINAL(row, 60 s)
  await waitFinal(row, 60_000);
  await highlight(row);
  const actual = await readRow(row);
  note('actual', actual);
  // Evidence only (not an expectation): what /api/results stored for this item (message · msg_len = L).
  const api = await page.request.get('/api/results');
  if (api.ok()) {
    const stored = ((await api.json()).items ?? []).find((i: { id: unknown }) => String(i.id) === actual.id);
    if (stored) note('api-item', { message: stored.message, msg_len: stored.msg_len, status: stored.status });
    if (tc.expect.msgLen !== undefined) expect.soft(stored?.msg_len, 'msg_len (L after trim)').toBe(tc.expect.msgLen);
  }

  // (5) expected result of this case
  expect(actual.status, `${tc.id} data-status`).toBe(tc.expect.status);
  if (tc.expect.category !== undefined) {
    await expect.soft(row.getByTestId('result-category'), 'result-category').toHaveText(tc.expect.category);
  }
  if (tc.expect.conf !== undefined) {
    await expect.soft(row.getByTestId('result-conf'), 'result-conf').toHaveText(String(tc.expect.conf));
  }
  if (tc.expect.intent !== undefined) {
    await expect.soft(row.getByTestId('result-intent'), 'result-intent').toHaveText(tc.expect.intent);
  }
  if (tc.expect.message !== undefined) {
    // exact text (toHaveText would normalise the spaces this case is about)
    expect.soft(actual.message, 'result-message (exact)').toBe(tc.expect.message);
  }
  // common expectations of ST-RULE
  expect.soft(actual.unit, 'data-unit').toBe('U1');
  expect.soft(actual.urgent, 'data-urgent').toBe('false');
  expect.soft(actual.attempts, 'data-attempts').toBe('1');
  expect.soft(actual.originalStatus, 'data-original-status = data-status').toBe(actual.status);

  // (6) R3: reply draft length on the detail page
  if (tc.expect.replyLength !== undefined) {
    await settle(page);
    await row.getByTestId('result-link').click();
    await page.waitForURL(new RegExp(`/results/${actual.id}$`));
    const detail = page.getByTestId('item-detail');
    const draft = page.getByTestId('reply-draft');
    await expect(detail).toHaveAttribute('data-status', tc.expect.status);
    await expect(draft).toHaveAttribute('data-length', String(tc.expect.replyLength));
    const text = (await draft.textContent()) ?? '';
    expect.soft([...text].length, 'reply-draft text length (code points)').toBe(tc.expect.replyLength);
    note('reply-draft', { length: await draft.getAttribute('data-length'), text });
    await highlight(draft);
  }
  await settle(page);
}

// No describe wrapper: test-results/<folder> then starts with the TC id (D07 maps videos → GIF).
test.beforeAll(async ({ request }) => {
  await waitHealthy(request);
  await resetSystem(request); // S-RESET once before the group
});

for (const tc of RULE_CASES) {
  test(
    `${tc.id} ${tc.title}`,
    {
      tag: tc.minimum ? ['@group1', '@minimum'] : ['@group1'],
      annotation: [
        { type: 'rule', description: tc.rule },
        { type: 'input', description: JSON.stringify(tc.text) },
        { type: 'expected', description: JSON.stringify(tc.expect) },
      ],
    },
    async ({ page }) => {
      await runRuleCase(page, tc);
    },
  );
}

test(
  'TC-SSE-1 reply draft streams over SSE and grows at least 3 times before the final status',
  {
    tag: ['@group1', '@minimum'],
    annotation: [
      { type: 'rule', description: 'FR-07 · FR-14 · NFR-05' },
      { type: 'input', description: JSON.stringify(SSE_TEXT) },
    ],
  },
  async ({ page, request }) => {
    await login(page, 'staff1');
    try {
      // (1) S-PAUSE(true) so the item waits in QUEUED while we open its page
      await setDispatcherPaused(request, true);

      // (2) S-SUBMIT · (3) /results → data-id of item 1
      const batchId = await submitAccepted(page, [SSE_TEXT], false);
      note('batch', batchId);
      await page.goto('/results');
      const row = resultRow(page, batchId, 1);
      await expect(row).toHaveAttribute('data-status', 'QUEUED');
      const id = await row.getAttribute('data-id');
      expect(id).toMatch(/^\d+$/);

      // (4) open /results/<id> and wait for item-detail
      await page.goto(`/results/${id}`);
      const detail = page.getByTestId('item-detail');
      const draft = page.getByTestId('reply-draft');
      await expect(detail).toHaveAttribute('data-status', 'QUEUED');
      // EventSource connected (page shows the live marker while pending)
      await expect(page.getByText('กำลังสตรีม')).toBeVisible({ timeout: 10_000 }).catch(() => {});

      // (5)(6) observer on item-detail + first sample now + 50 ms interval backup
      await page.evaluate(() => {
        type Sample = { len: number; status: string; streaming: boolean; t: number; src: string };
        const w = window as unknown as { __samples: Sample[]; __sampleTimer?: number; __mo?: MutationObserver };
        const t0 = performance.now();
        w.__samples = [];
        const take = (src: string) => {
          const d = document.querySelector('[data-testid="item-detail"]');
          const r = document.querySelector('[data-testid="reply-draft"]');
          const len = [...(r?.textContent ?? '')].length;
          const status = d?.getAttribute('data-status') ?? '';
          const streaming = (d?.textContent ?? '').includes('กำลังสตรีม');
          const last = w.__samples[w.__samples.length - 1];
          if (last && last.len === len && last.status === status && last.streaming === streaming) return;
          w.__samples.push({ len, status, streaming, t: Math.round(performance.now() - t0), src });
        };
        take('init');
        const target = document.querySelector('[data-testid="item-detail"]');
        if (target) {
          w.__mo = new MutationObserver(() => take('mo'));
          w.__mo.observe(target, { childList: true, subtree: true, characterData: true, attributes: true });
        }
        w.__sampleTimer = window.setInterval(() => take('iv'), 50);
      });
      await highlight(draft, '#1b6fe5');

      // (7) S-PAUSE(false) · (8) wait for OK ≤ 30 s
      await setDispatcherPaused(request, false);
      await expect(detail).toHaveAttribute('data-status', 'OK', { timeout: 30_000 });
      await expect(draft).toHaveAttribute('data-length', String(SSE_REPLY_LENGTH), { timeout: 10_000 });

      // (9) stop sampling and read
      const samples = await page.evaluate(() => {
        const w = window as unknown as { __samples: { len: number; status: string; streaming: boolean; t: number; src: string }[]; __sampleTimer?: number; __mo?: MutationObserver };
        if (w.__sampleTimer) clearInterval(w.__sampleTimer);
        w.__mo?.disconnect();
        return w.__samples;
      });
      await test.info().attach('sse-samples.json', { body: JSON.stringify(samples, null, 1), contentType: 'application/json' });

      // (a) growth before the first OK sample: ≥ 3 increases, never shrinking
      const firstOk = samples.findIndex(s => s.status === 'OK');
      const before = firstOk === -1 ? samples : samples.slice(0, firstOk);
      let increases = 0;
      let decreases = 0;
      for (let i = 1; i < before.length; i++) {
        if (before[i].len > before[i - 1].len) increases++;
        if (before[i].len < before[i - 1].len) decreases++;
      }
      const lens = before.map(s => s.len);
      const ttft = await draft.getAttribute('data-ttft-ms');
      note('sse', { increases, decreases, lens: lens.join(','), firstOkIndex: firstOk, samples: samples.length, ttft });
      expect.soft(increases, '(a) reply-draft grew ≥ 3 times before OK').toBeGreaterThanOrEqual(3);
      expect.soft(new Set(lens).size, '(a) ≥ 4 distinct lengths incl. the base').toBeGreaterThanOrEqual(4);
      expect.soft(decreases, '(a) length never decreased before OK').toBe(0);

      // (b) final draft = 'x' × 120
      expect.soft(await draft.textContent(), '(b) reply-draft text').toBe('x'.repeat(SSE_REPLY_LENGTH));

      // (c) data-ttft-ms is an integer > 0
      expect.soft(ttft ?? '', '(c) data-ttft-ms is an integer').toMatch(/^\d+$/);
      expect.soft(Number(ttft), '(c) data-ttft-ms > 0').toBeGreaterThan(0);

      // (d) the live marker "(กำลังสตรีม…)" was shown while the draft was streaming
      const liveWhileStreaming = samples.some(s => s.streaming && s.status === 'PROCESSING' && s.len > 0);
      expect.soft(liveWhileStreaming, '(d) "(กำลังสตรีม…)" shown while PROCESSING with a partial draft').toBe(true);

      await settle(page);
    } finally {
      // never leave the Dispatcher paused for the next test
      await setDispatcherPaused(request, false);
    }
  },
);
