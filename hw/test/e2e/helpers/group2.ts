import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { FINAL_RE } from './env';
import { submitViaAPI } from './submit';

/**
 * Group 2 helpers (D06) · TEST-PLAN.md §2.1 steps that group 1 did not need:
 * S-PENDING · S-REPORT · S-OVR · S-NGINX-LOG · docker compose · bulk S-SUBMIT-API.
 * Mock-mode values only, no secrets.
 */

/** app/ of this plan (docker compose project `supporttriage`, nginx log in app/logs). */
export const APP_DIR = process.env.APP_DIR ?? path.resolve(__dirname, '../../../app');
export const NGINX_LOG = path.join(APP_DIR, 'logs', 'nginx_access.log');
export const STUDENT_TAG = process.env.STUDENT_TAG ?? 'hw-29b-axq9g1';
/** BUG_MODE this run is expected to use (normal run 0 · D08 run 1) · TC-BUG-1 step (2). */
export const EXPECT_BUG_MODE = process.env.EXPECT_BUG_MODE ?? '0';

/** Store a value as a test annotation (goes into results.json). */
export function note(type: string, value: unknown): void {
  test.info().annotations.push({ type, description: typeof value === 'string' ? value : JSON.stringify(value) });
}

/** Hold the last frame a moment so the video/GIF ends on the checked state. */
export const settle = (page: Page, ms = 1_000) => page.waitForTimeout(ms);

/** A context with video and no login (anonymous user) · same video settings as loginInNewContext. */
export async function newVideoContext(browser: Browser, label: string): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    recordVideo: { dir: test.info().outputPath(`video-${label}`), size: { width: 960, height: 540 } },
  });
  return { context, page: await context.newPage() };
}

/** Close extra contexts (saves their videos) without hiding the test's own error. */
export async function closeAll(...contexts: (BrowserContext | undefined)[]): Promise<void> {
  for (const c of contexts) await c?.close().catch(() => {});
}

// ---------- docker compose (cwd app/) ----------

/** `docker compose -p supporttriage <args>` in app/ · returns stdout. */
export function compose(args: string[], timeoutMs = 60_000): string {
  return execFileSync('docker', ['compose', '-p', 'supporttriage', ...args], {
    cwd: APP_DIR, encoding: 'utf8', timeout: timeoutMs, stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** State of one compose service ('running' · 'exited' · '' when missing). */
export function serviceState(service: string): string {
  try {
    const out = compose(['ps', '--all', '--format', '{{.Service}} {{.State}}']);
    const line = out.split('\n').find(l => l.startsWith(`${service} `));
    return line ? line.split(' ')[1] : '';
  } catch {
    return '';
  }
}

// ---------- results ----------

export type ApiItem = {
  id: number | string; batch_id: number | string; unit_id: string; urgent: boolean; line_no: number;
  message: string; msg_len: number; status: string; original_status: string | null; seq: number | null;
  attempts: number; upstream: string | null; request_id: string | null; category: string | null;
  intent: string | null; conf_pct: number | null; reply_len: number | null; received_at: string;
  finished_at: string | null;
};

/** GET /api/results with the cookies of the page (what that account may see). */
export async function apiItems(page: Page): Promise<ApiItem[]> {
  const res = await page.request.get('/api/results');
  expect(res.ok(), `GET /api/results → ${res.status()}`).toBe(true);
  return ((await res.json()).items ?? []) as ApiItem[];
}

/** Wait (API, cookies of page) until `count` items of the batches exist and all are final. */
export async function waitBatchesFinalApi(
  page: Page, batchIds: string[], count: number, timeoutMs = 60_000,
): Promise<ApiItem[]> {
  const ids = new Set(batchIds.map(String));
  let last: ApiItem[] = [];
  await expect
    .poll(
      async () => {
        last = (await apiItems(page)).filter(i => ids.has(String(i.batch_id)));
        const pending = last.filter(i => !FINAL_RE.test(i.status)).length;
        return `${last.length} rows · ${pending} pending`;
      },
      { timeout: timeoutMs, intervals: [500, 1_000], message: `${count} final rows in batches ${[...ids].join(',')}` },
    )
    .toBe(`${count} rows · 0 pending`);
  return last;
}

/** goto /results and read results-count[data-count] once the first load finished. */
export async function resultsCount(page: Page): Promise<number> {
  await page.goto('/results');
  const c = page.getByTestId('results-count');
  await expect(c).toContainText('ทั้งหมด');
  return Number(await c.getAttribute('data-count'));
}

/** result-row whose result-message is exactly `msg` (on the current /results page). */
export function rowByMessage(page: Page, msg: string): Locator {
  return page.getByTestId('result-row').filter({
    has: page.getByTestId('result-message').getByText(msg, { exact: true }),
  });
}

/** Read the same attributes the plan checks, for every row of a batch, ordered by data-item. */
export async function readBatchRows(page: Page, batchId: string) {
  const rows = await page.locator(`[data-testid="result-row"][data-batch="${batchId}"]`).evaluateAll(els =>
    els.map(el => ({
      id: el.getAttribute('data-id') ?? '',
      item: Number(el.getAttribute('data-item')),
      unit: el.getAttribute('data-unit') ?? '',
      urgent: el.getAttribute('data-urgent') ?? '',
      status: el.getAttribute('data-status') ?? '',
      originalStatus: el.getAttribute('data-original-status') ?? '',
      seq: el.getAttribute('data-seq') ?? '',
      attempts: el.getAttribute('data-attempts') ?? '',
      upstream: el.getAttribute('data-upstream') ?? '',
      requestId: el.getAttribute('data-request-id') ?? '',
      message: el.querySelector('[data-testid="result-message"]')?.textContent ?? '',
      category: el.querySelector('[data-testid="result-category"]')?.textContent ?? '',
      intent: el.querySelector('[data-testid="result-intent"]')?.textContent ?? '',
      conf: el.querySelector('[data-testid="result-conf"]')?.textContent ?? '',
      hasOverride: !!el.querySelector('[data-testid="override-open"]'),
    })),
  );
  return rows.sort((a, b) => a.item - b.item);
}

// ---------- bulk submit (S-SUBMIT-API) ----------

export type ApiSubmit = { status: number; batchId: string; count: number; retryAfter: string | null; error: string };

/** One S-SUBMIT-API call, decoded. */
export async function submitApi(page: Page, lines: string[], urgent = false): Promise<ApiSubmit> {
  const res = await submitViaAPI(page, lines, urgent);
  const body = await res.json().catch(() => ({}));
  return {
    status: res.status(),
    batchId: body.batch_id !== undefined ? String(body.batch_id) : '',
    count: Array.isArray(body.items) ? body.items.length : 0,
    retryAfter: res.headers()['retry-after'] ?? null,
    error: body.error ?? '',
  };
}

/** S-SUBMIT-API in batches of ≤ 30 lines. */
export async function submitApiChunks(page: Page, lines: string[], urgent = false, size = 30): Promise<ApiSubmit[]> {
  const out: ApiSubmit[] = [];
  for (let i = 0; i < lines.length; i += size) out.push(await submitApi(page, lines.slice(i, i + size), urgent));
  return out;
}

/** `${prefix} 001` … (3 digits) */
export const seq3 = (prefix: string, from: number, to: number): string[] =>
  Array.from({ length: to - from + 1 }, (_, i) => `${prefix} ${String(from + i).padStart(3, '0')}`);

// ---------- S-PENDING (admin1 /telemetry) ----------

/** S-PENDING(): reload /telemetry and read telemetry-pending innerText as an integer. */
export async function readPending(page: Page): Promise<number> {
  await page.goto('/telemetry');
  const el = page.getByTestId('telemetry-pending');
  await expect(el).toHaveAttribute('data-pending', /^\d+$/);
  const text = (await el.innerText()).trim();
  expect(text, 'telemetry-pending innerText is an integer').toMatch(/^\d+$/);
  return Number(text);
}

/** Wait until telemetry-pending shows `n` (page polls every 2 s). */
export async function waitPending(page: Page, n: number, timeoutMs = 30_000): Promise<void> {
  if (!/\/telemetry/.test(page.url())) await page.goto('/telemetry');
  await expect(page.getByTestId('telemetry-pending')).toHaveText(String(n), { timeout: timeoutMs });
}

/** P straight from GET /api/telemetry (same source the telemetry page polls). */
export async function apiPending(page: Page): Promise<number> {
  const res = await page.request.get('/api/telemetry');
  expect(res.ok(), `GET /api/telemetry → ${res.status()}`).toBe(true);
  return Number((await res.json()).pending);
}

export type UpstreamRow = { upstream: string; state: string; count: string };

export async function readUpstreamRows(page: Page): Promise<UpstreamRow[]> {
  return page.getByTestId('upstream-row').evaluateAll(els =>
    els.map(e => ({
      upstream: e.getAttribute('data-upstream') ?? '',
      state: e.getAttribute('data-state') ?? '',
      count: e.getAttribute('data-count') ?? '',
    })),
  );
}

// ---------- S-REPORT (reviewer1 /report) ----------

export type ReportData = {
  date: string; unit: string; okRate: string; alert: string; total: string; nOk: string; nWarn: string;
  nAlert: string; nInvalid: string; nError: string;
};

export const reportRow = (page: Page, unit: string): Locator =>
  page.locator(`[data-testid="report-row"][data-unit="${unit}"]`);

export async function readReportRow(row: Locator): Promise<ReportData> {
  return row.evaluate(el => {
    const a = (n: string) => el.getAttribute(n) ?? '';
    return {
      date: a('data-date'), unit: a('data-unit'), okRate: a('data-ok-rate'), alert: a('data-alert'),
      total: a('data-total'), nOk: a('data-n-ok'), nWarn: a('data-n-warn'), nAlert: a('data-n-alert'),
      nInvalid: a('data-n-invalid'), nError: a('data-n-error'),
    };
  });
}

/**
 * S-REPORT(unit): goto /report (if not there), wait for the unit's row and, when given,
 * for data-total = expectTotal (the page polls every 2 s), then read every attribute.
 */
export async function sReport(page: Page, unit: string, expectTotal?: number): Promise<ReportData> {
  if (!/\/report/.test(page.url())) await page.goto('/report');
  const row = reportRow(page, unit);
  await expect(row).toHaveCount(1, { timeout: 15_000 });
  if (expectTotal !== undefined) {
    await expect(row).toHaveAttribute('data-total', String(expectTotal), { timeout: 15_000 }).catch(() => {});
  }
  return readReportRow(row);
}

/** Today's date in Asia/Bangkok as YYYY-MM-DD (shift by `days`). */
export function bangkokDate(days = 0): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date(Date.now() + days * 86_400_000));
}

// ---------- S-OVR (reviewer1 /results) ----------

/**
 * S-OVR(row, st, reason): click override-open in the row → override-dialog → status → reason →
 * override-submit. Returns the HTTP answer of POST /api/override (the dialog shows it).
 */
export async function overrideViaUI(
  page: Page, row: Locator, status: string, reason: string, open = true,
): Promise<{ http: number; body: string }> {
  const dialog = page.getByTestId('override-dialog');
  if (open) {
    await row.getByTestId('override-open').click();
    await expect(dialog).toBeVisible();
  }
  await page.getByTestId('override-status').selectOption(status);
  await page.getByTestId('override-reason').fill(reason);
  const answer = page.waitForResponse(r => r.url().includes('/api/override') && r.request().method() === 'POST');
  await page.getByTestId('override-submit').click();
  const res = await answer;
  return { http: res.status(), body: await res.text() };
}

// ---------- S-NGINX-LOG ----------

export type NginxLine = {
  requestId: string; msec: string; upstream: string; upstreamTime: string; requestTime: string;
  status: string; method: string; uri: string; tag: string; raw: string;
};

export function parseNginxLine(raw: string): NginxLine {
  const f = raw.split('|');
  return {
    requestId: f[0] ?? '', msec: f[1] ?? '', upstream: f[2] ?? '', upstreamTime: f[3] ?? '',
    requestTime: f[4] ?? '', status: f[5] ?? '', method: f[6] ?? '', uri: f[7] ?? '', tag: f[8] ?? '', raw,
  };
}

/** Size in bytes of the nginx access log now (mark before sending · TC-G5-2). */
export function nginxLogSize(): number {
  return fs.existsSync(NGINX_LOG) ? fs.statSync(NGINX_LOG).size : 0;
}

/** Lines of the nginx access log after byte offset `from` (whole file when 0). */
export function nginxLogLines(from = 0): NginxLine[] {
  if (!fs.existsSync(NGINX_LOG)) return [];
  const buf = fs.readFileSync(NGINX_LOG);
  return buf.subarray(from).toString('utf8').split('\n').filter(l => l.trim()).map(parseNginxLine);
}

/** Last address of an upstream list (`a:8002, b:8001` → `b:8001`). */
export const lastUpstream = (field: string): string => field.split(/\s*,\s*|\s+:\s+/).filter(Boolean).at(-1) ?? '';
export const portOf = (addr: string): string => addr.match(/:(\d+)$/)?.[1] ?? '';
