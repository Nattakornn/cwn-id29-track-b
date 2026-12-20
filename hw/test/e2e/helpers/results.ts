import { expect, type Locator, type Page } from '@playwright/test';
import { FINAL_RE } from './env';

/** Row of one item: result-row[data-batch=<batch>][data-item=<n>] (data-item starts at 1). */
export function resultRow(page: Page, batchId: string, item: number): Locator {
  return page.locator(`[data-testid="result-row"][data-batch="${batchId}"][data-item="${item}"]`);
}

/** All rows of one batch. */
export function batchRows(page: Page, batchId: string): Locator {
  return page.locator(`[data-testid="result-row"][data-batch="${batchId}"]`);
}

/** S-WAIT-FINAL(row, t): wait (no reload; /results polls every 2 s) until the row has a final status. */
export async function waitFinal(row: Locator, timeoutMs = 60_000): Promise<string> {
  await expect(row).toHaveAttribute('data-status', FINAL_RE, { timeout: timeoutMs });
  return (await row.getAttribute('data-status')) ?? '';
}

/** Wait until the batch shows `count` rows on /results and every row has a final status. */
export async function waitBatchFinal(page: Page, batchId: string, count: number, timeoutMs = 60_000): Promise<void> {
  const rows = batchRows(page, batchId);
  await expect
    .poll(
      async () => {
        const statuses = await rows.evaluateAll(els => els.map(e => e.getAttribute('data-status') ?? ''));
        const pending = statuses.filter(s => !/^(OK|WARN|ALERT|INVALID|ERROR)$/.test(s)).length;
        return `${statuses.length} rows · ${pending} pending`;
      },
      { timeout: timeoutMs, intervals: [500, 1_000], message: `batch ${batchId}: ${count} final rows` },
    )
    .toBe(`${count} rows · 0 pending`);
}

/** Same wait through GET /api/results (cookies of the page) for large batches. */
export async function waitBatchFinalApi(page: Page, batchId: string, count: number, timeoutMs = 90_000): Promise<void> {
  await expect
    .poll(
      async () => {
        const res = await page.request.get('/api/results');
        if (!res.ok()) return `HTTP ${res.status()}`;
        const items = ((await res.json()).items ?? []) as { batch_id: number | string; status: string }[];
        const mine = items.filter(i => String(i.batch_id) === String(batchId));
        const pending = mine.filter(i => !FINAL_RE.test(i.status)).length;
        return `${mine.length} rows · ${pending} pending`;
      },
      { timeout: timeoutMs, intervals: [1_000], message: `batch ${batchId}: ${count} final rows (API)` },
    )
    .toBe(`${count} rows · 0 pending`);
}

export type RowData = {
  id: string; batch: string; item: string; unit: string; urgent: string; status: string;
  originalStatus: string; seq: string; attempts: string; upstream: string; requestId: string;
  message: string | null; category: string | null; intent: string | null; conf: string | null;
};

/** Every attribute and cell the tests check, read in one go (for asserts and evidence). */
export async function readRow(row: Locator): Promise<RowData> {
  return row.evaluate(el => {
    const a = (n: string) => el.getAttribute(n) ?? '';
    const cell = (id: string) => el.querySelector(`[data-testid="${id}"]`)?.textContent ?? null;
    return {
      id: a('data-id'), batch: a('data-batch'), item: a('data-item'), unit: a('data-unit'),
      urgent: a('data-urgent'), status: a('data-status'), originalStatus: a('data-original-status'),
      seq: a('data-seq'), attempts: a('data-attempts'), upstream: a('data-upstream'),
      requestId: a('data-request-id'), message: cell('result-message'), category: cell('result-category'),
      intent: cell('result-intent'), conf: cell('result-conf'),
    };
  });
}

/** Outline an element and scroll it into view so the video/GIF shows what was checked. */
export async function highlight(target: Locator, color = '#e5341b'): Promise<void> {
  await target.evaluate((el, c) => {
    (el as HTMLElement).style.outline = `3px solid ${c}`;
    (el as HTMLElement).style.outlineOffset = '-3px';
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
  }, color);
}
