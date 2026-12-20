import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';
import {
  APP_DIR, EXPECT_BUG_MODE, HOME, PASSWORD, STUDENT_TAG, TEST_KEY,
  apiItems, closeAll, compose, highlight, login, loginInNewContext, logout, newVideoContext, note,
  readBatchRows, resetSystem, resultRow, setDispatcherPaused, settle, submitAccepted, waitBatchFinal,
  waitFinal, waitHealthy, type Account,
} from '../helpers';

/**
 * Group 2 · §4.1 login and permissions + §4.10 other parts (TEST-PLAN.md §6 `auth.spec`):
 * TC-AUTH-1 · TC-AUTH-2 · TC-G12-1 → TC-G12-2 · TC-G12-3 · TC-G12-4 · TC-STAMP-1 · TC-API-1 · TC-SCOPE-1 · TC-BUG-1
 * The test's own `page` is the account the case is about (its video = the GIF); other accounts
 * get their own context with video (loginInNewContext / newVideoContext).
 */

const TAG = { tag: ['@group2'] };
const ACCOUNTS: Account[] = ['staff1', 'staff2', 'reviewer1', 'admin1'];

/** URL is /login, or the page answered 403. */
async function expectLoginOr403(page: Page, url: string, hidden: string[]) {
  const res = await page.goto(url);
  const status = res?.status() ?? 0;
  const pathname = new URL(page.url()).pathname;
  note(`goto ${url}`, { finalPath: pathname, status });
  expect.soft(pathname === '/login' || status === 403, `${url} → /login or 403 (got ${pathname} ${status})`).toBe(true);
  for (const id of hidden) await expect.soft(page.getByTestId(id), `${url}: no ${id}`).toHaveCount(0);
}

test.beforeAll(async ({ request }) => {
  await waitHealthy(request);
});

test('TC-AUTH-1 login works for all 4 accounts and a wrong password is refused', TAG, async ({ page, browser }) => {
  // (1)(2) wrong password · upper-case user · unknown user, in this fresh context
  const tries: [string, string][] = [['staff1', 'wrong-pass'], ['STAFF1', PASSWORD], ['nobody', PASSWORD]];
  for (const [user, pass] of tries) {
    await page.goto('/login');
    await page.getByTestId('login-username').fill(user);
    await page.getByTestId('login-password').fill(pass);
    const answer = page.waitForResponse(r => r.url().includes('/api/auth/login') && r.request().method() === 'POST');
    await page.getByTestId('login-submit').click();
    const res = await answer;
    const err = page.getByTestId('login-error');
    await expect(err).toBeVisible();
    await highlight(err);
    const text = (await err.innerText()).trim();
    note(`login ${user}/${pass === PASSWORD ? '<correct>' : pass}`, { http: res.status(), error: text, url: page.url() });
    expect.soft(text.length, `${user}: login-error is not empty`).toBeGreaterThan(0);
    await expect.soft(page, `${user}: stays on /login`).toHaveURL(/\/login(\?|$)/);
    const cookies = await page.context().cookies();
    expect.soft(cookies.some(c => c.name === 'support_session'), `${user}: no support_session cookie`).toBe(false);
    await settle(page, 500);
  }

  // (3) S-LOGIN of each account in its own context (staff1 in this page's context, which has no session)
  const extra = [];
  try {
    for (const user of ACCOUNTS) {
      let p: Page;
      if (user === 'staff1') {
        p = await login(page, user);
      } else {
        const c = await loginInNewContext(browser, user);
        extra.push(c.context);
        p = c.page;
      }
      await expect.soft(p, `${user} lands on ${HOME[user]}`).toHaveURL(new RegExp(`${HOME[user]}(\\?|$)`));
      await expect.soft(p.getByTestId('current-user'), `${user}: current-user`).toContainText(user);
      await expect.soft(p.getByTestId('build-stamp'), `${user}: build-stamp`).toBeVisible();
      note(`home ${user}`, new URL(p.url()).pathname);
    }
    await highlight(page.getByTestId('current-user'));
    await settle(page);
  } finally {
    await closeAll(...extra);
  }
});

test('TC-AUTH-2 after logout pages that need a login are closed', TAG, async ({ page }) => {
  await login(page, 'staff1');
  expect((await page.context().cookies()).some(c => c.name === 'support_session')).toBe(true);
  // (1) logout → /login and the session cookie is gone
  await logout(page);
  await expect(page).toHaveURL(/\/login(\?|$)/);
  const cookies = await page.context().cookies();
  expect.soft(cookies.some(c => c.name === 'support_session'), 'support_session removed').toBe(false);
  // (2) /results → /login
  await page.goto('/results');
  await expect.soft(page, '/results after logout → /login').toHaveURL(/\/login(\?|$)/);
  await expect.soft(page.getByTestId('results-table')).toHaveCount(0);
  // (3) API → 401 / 403
  const api = await page.request.get('/api/results');
  note('GET /api/results after logout', api.status());
  expect([401, 403], `GET /api/results → ${api.status()}`).toContain(api.status());
  await settle(page);
});

test.describe.serial(() => {
  let u1ItemId = '';
  let u1Status = '';

  test('TC-G12-1 staff2 cannot see U1 items · reviewer1 sees every unit', TAG, async ({ page, request, browser }) => {
    await resetSystem(request);
    const s1 = await loginInNewContext(browser, 'staff1');
    const rv = { context: undefined as undefined | Awaited<ReturnType<typeof loginInNewContext>>['context'] };
    try {
      await login(page, 'staff2');
      // (1)(2) both units submit 2 lines
      const b1 = await submitAccepted(s1.page, ['u1 where is my order', 'u1 refund please now'], false);
      const b2 = await submitAccepted(page, ['u2 where is my order', 'u2 track my parcel'], false);
      note('batches', { U1: b1, U2: b2 });
      // (3) all final
      await s1.page.goto('/results');
      await waitBatchFinal(s1.page, b1, 2, 60_000);
      const u1 = await readBatchRows(s1.page, b1);
      u1ItemId = u1[0].id;
      u1Status = u1[0].status;

      // (4) staff2 /results: only U2
      await page.goto('/results');
      await waitBatchFinal(page, b2, 2, 60_000);
      const rows = page.getByTestId('result-row');
      const units = await rows.evaluateAll(els => els.map(e => e.getAttribute('data-unit')));
      note('staff2 units', units);
      expect.soft(units.every(u => u === 'U2'), 'every row data-unit=U2').toBe(true);
      await expect.soft(page.locator('[data-testid="result-row"][data-unit="U1"]')).toHaveCount(0);
      await expect.soft(page.getByTestId('results-count')).toHaveAttribute('data-count', '2');
      await expect.soft(page.getByTestId('override-open'), 'staff2 has no override-open').toHaveCount(0);
      await highlight(page.getByTestId('results-table'));
      await settle(page);

      // (5) staff2 opens the U1 item directly · and through the API
      const res = await page.goto(`/results/${u1ItemId}`);
      const pathname = new URL(page.url()).pathname;
      note('staff2 goto U1 item', { id: u1ItemId, finalPath: pathname, status: res?.status() });
      expect.soft(pathname === '/login' || res?.status() === 403, '/results/<U1 id> → /login or 403').toBe(true);
      await expect.soft(page.getByTestId('item-detail')).toHaveCount(0);
      const api = await page.request.get(`/api/items/${u1ItemId}`);
      note('staff2 GET /api/items/<U1 id>', api.status());
      expect.soft(api.status(), 'GET /api/items/<U1 id> as staff2').toBe(403);

      // (6) reviewer1 sees all 4 rows with override-open
      const r = await loginInNewContext(browser, 'reviewer1');
      rv.context = r.context;
      await r.page.goto('/results');
      await expect(r.page.getByTestId('result-row')).toHaveCount(4);
      await expect.soft(r.page.locator('[data-testid="result-row"][data-unit="U1"]')).toHaveCount(2);
      await expect.soft(r.page.locator('[data-testid="result-row"][data-unit="U2"]')).toHaveCount(2);
      await expect.soft(r.page.locator('[data-testid="result-row"] [data-testid="override-open"]')).toHaveCount(4);
      await settle(r.page);
    } finally {
      await closeAll(s1.context, rv.context);
    }
  });

  test('TC-G12-2 admin1 cannot submit or override', TAG, async ({ page, browser }) => {
    expect(u1ItemId, 'item from TC-G12-1').not.toBe('');
    const rv = await loginInNewContext(browser, 'reviewer1');
    try {
      await rv.page.goto('/results');
      await expect(rv.page.getByTestId('result-row').first()).toBeVisible();
      const before = await rv.page.getByTestId('result-row').count();

      await login(page, 'admin1');
      // (1) /submit · (2) /results · /report
      await expectLoginOr403(page, '/submit', ['submit-text']);
      await expectLoginOr403(page, '/results', ['override-open', 'result-row']);
      await expectLoginOr403(page, '/report', ['report-row']);

      // (3) POST /api/submit · (4) POST /api/override with admin1's cookies
      const sub = await page.request.post('/api/submit', { data: { lines: 'admin try submit', urgent: false } });
      const ovr = await page.request.post('/api/override', {
        data: { itemId: u1ItemId, item_id: u1ItemId, status: 'OK', reason: 'admin override try' },
      });
      note('admin1 api', { submit: sub.status(), override: ovr.status() });
      expect.soft(sub.status(), 'POST /api/submit as admin1').toBe(403);
      expect.soft(ovr.status(), 'POST /api/override as admin1').toBe(403);

      // reviewer1: same number of rows · status of <id> unchanged
      await rv.page.reload();
      await expect.soft(rv.page.getByTestId('result-row')).toHaveCount(before);
      const row = rv.page.locator(`[data-testid="result-row"][data-id="${u1ItemId}"]`);
      await expect.soft(row).toHaveAttribute('data-status', u1Status);
      await expect.soft(row).toHaveAttribute('data-original-status', u1Status);
      await expect.soft(rowsWithText(rv.page, 'admin try submit')).toHaveCount(0);
      note('reviewer1 rows', { before, after: await rv.page.getByTestId('result-row').count(), id: u1ItemId, status: u1Status });
      await settle(page);
    } finally {
      await closeAll(rv.context);
    }
  });
});

function rowsWithText(page: Page, text: string) {
  return page.getByTestId('result-message').getByText(text, { exact: true });
}

test('TC-G12-3 staff1 cannot open /telemetry or /report · anonymous users go to /login', TAG, async ({ page, browser }) => {
  const extra = [];
  try {
    // (1) staff1 pages
    await login(page, 'staff1');
    await expectLoginOr403(page, '/telemetry', ['telemetry-pending']);
    await expectLoginOr403(page, '/report', ['report-row']);
    // (2) staff1 API
    const tel = await page.request.get('/api/telemetry');
    const rep = await page.request.get('/api/report');
    note('staff1 api', { telemetry: tel.status(), report: rep.status() });
    expect.soft(tel.status(), 'GET /api/telemetry as staff1').toBe(403);
    expect.soft(rep.status(), 'GET /api/report as staff1').toBe(403);

    // (3) reviewer1
    const rv = await loginInNewContext(browser, 'reviewer1');
    extra.push(rv.context);
    await expectLoginOr403(rv.page, '/telemetry', ['telemetry-pending']);
    await expectLoginOr403(rv.page, '/submit', ['submit-text']);

    // (4) not logged in
    const anon = await newVideoContext(browser, 'anonymous');
    extra.push(anon.context);
    for (const url of ['/submit', '/results', '/report', '/telemetry']) {
      await expectLoginOr403(anon.page, url, ['submit-text', 'result-row', 'report-row', 'telemetry-pending']);
    }
    await page.goto('/telemetry');
    await settle(page);
  } finally {
    await closeAll(...extra);
  }
});

test('TC-G12-4 /telemetry shows no customer text or reply draft', TAG, async ({ page, request, browser }) => {
  await resetSystem(request);
  const s1 = await loginInNewContext(browser, 'staff1');
  try {
    // (1) staff1 sends a unique message and waits for the final status
    const batch = await submitAccepted(s1.page, ['zq29marker order 55501 for alice'], false);
    await s1.page.goto('/results');
    const status = await waitFinal(resultRow(s1.page, batch, 1), 60_000);
    note('marker item', { batch, status });

    // (2) admin1 /telemetry · (3) HTML and JSON
    await login(page, 'admin1');
    await expect(page.getByTestId('telemetry-pending')).toHaveAttribute('data-pending', /^\d+$/);
    await expect(page.getByTestId('upstream-row').first()).toBeVisible();
    const html = await page.content();
    const json = await (await page.request.get('/api/telemetry')).text();
    note('telemetry json', json);
    for (const s of ['zq29marker', '55501', 'alice', 'xxxxxxxxxx']) {
      expect.soft(html.includes(s), `HTML has no "${s}"`).toBe(false);
      expect.soft(json.includes(s), `JSON has no "${s}"`).toBe(false);
    }
    await expect.soft(page.getByTestId('telemetry-pending')).toBeVisible();
    expect.soft(await page.getByTestId('upstream-row').count(), 'upstream-row ≥ 1').toBeGreaterThanOrEqual(1);
    await highlight(page.getByTestId('upstream-table'));
    await settle(page);
  } finally {
    await closeAll(s1.context);
  }
});

test('TC-STAMP-1 build-stamp on every page', TAG, async ({ page, browser }) => {
  let gitCommit = '';
  try {
    gitCommit = execFileSync('git', ['-C', APP_DIR, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch { /* app/ is not in a git repo */ }
  note('git commit of app/', gitCommit || '(not a git repo)');

  const seen: Record<string, unknown>[] = [];
  async function checkStamp(p: Page, label: string) {
    const stamps = p.getByTestId('build-stamp');
    await expect.soft(stamps, `${label}: exactly 1 build-stamp`).toHaveCount(1);
    const stamp = stamps.first();
    await expect(stamp).toBeVisible();
    const attrs = await stamp.evaluate(el => ({
      tag: el.getAttribute('data-tag'), mode: el.getAttribute('data-ai-mode'), commit: el.getAttribute('data-commit'),
      text: el.textContent ?? '',
    }));
    const m = attrs.text.match(/(\d{4}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?) UTC/);
    const skewS = m ? Math.abs(Date.parse(m[1].replace(' ', 'T') + 'Z') - Date.now()) / 1000 : null;
    seen.push({ page: label, ...attrs, skewS });
    expect.soft(attrs.tag, `${label}: data-tag`).toBe(STUDENT_TAG);
    expect.soft(attrs.mode, `${label}: data-ai-mode`).toBe('mock');
    expect.soft(attrs.commit ?? '', `${label}: data-commit not empty`).not.toBe('');
    if (gitCommit) expect.soft(attrs.commit, `${label}: data-commit = git short HEAD`).toBe(gitCommit);
    expect.soft(attrs.text, `${label}: text has tag`).toContain(STUDENT_TAG);
    expect.soft(attrs.text, `${label}: text has mode`).toContain('mock');
    expect.soft(m, `${label}: UTC time in the text`).not.toBeNull();
    expect.soft(skewS ?? 9e9, `${label}: time within 120 s of the test machine (UTC)`).toBeLessThanOrEqual(120);
    await highlight(stamp);
  }

  const extra = [];
  try {
    // /login (not logged in) in this page
    await page.goto('/login');
    await checkStamp(page, '/login');
    // staff1: /submit · /results · /results/<id>
    await login(page, 'staff1');
    await checkStamp(page, '/submit');
    let items = await apiItems(page);
    if (items.length === 0) {
      await submitAccepted(page, ['stamp check order'], false);
      items = await apiItems(page);
    }
    await page.goto('/results');
    await expect(page.getByTestId('result-row').first()).toBeVisible();
    await checkStamp(page, '/results');
    await page.goto(`/results/${items[0].id}`);
    await expect(page.getByTestId('item-detail')).toBeVisible();
    await checkStamp(page, `/results/${items[0].id}`);
    // reviewer1 /report · admin1 /telemetry
    const rv = await loginInNewContext(browser, 'reviewer1');
    extra.push(rv.context);
    await rv.page.goto('/report');
    await checkStamp(rv.page, '/report');
    const ad = await loginInNewContext(browser, 'admin1');
    extra.push(ad.context);
    await checkStamp(ad.page, '/telemetry');
    note('build-stamps', seen);
    await settle(page);
  } finally {
    await closeAll(...extra);
  }
});

test('TC-API-1 health and the test API (reset · dispatcher · key required)', TAG, async ({ page, request, browser }) => {
  const rv = { context: undefined as undefined | Awaited<ReturnType<typeof loginInNewContext>>['context'] };
  try {
    // (1) health
    const health = await request.get('/api/health');
    const body = await health.text();
    note('health', { status: health.status(), body });
    expect.soft(health.status()).toBe(200);
    expect.soft(JSON.parse(body)).toEqual({ status: 'ok' });

    // (2) staff1 sends `api check before` and waits for OK · keep its id
    await login(page, 'staff1');
    const b0 = await submitAccepted(page, ['api check before'], false);
    await page.goto('/results');
    const row0 = resultRow(page, b0, 1);
    await expect.soft(row0).toHaveAttribute('data-status', 'OK', { timeout: 60_000 });
    const id0 = (await row0.getAttribute('data-id')) ?? '';
    note('item before reset', id0);
    const exists = async () => (await page.request.get(`/api/items/${id0}`)).status();

    // (3) reset without the key, then with a wrong key · the item must still be there after each
    const noKey = await request.post('/api/test/reset');
    const st1 = await exists();
    const wrongKey = await request.post('/api/test/reset', { headers: { 'X-Test-Key': 'wrong-key' } });
    const st2 = await exists();
    note('rejected resets', { noKey: noKey.status(), afterNoKey: st1, wrongKey: wrongKey.status(), afterWrongKey: st2 });
    expect.soft([401, 403], `reset without key → ${noKey.status()}`).toContain(noKey.status());
    expect.soft(st1, 'item still there after reset without key').toBe(200);
    expect.soft([401, 403], `reset with wrong key → ${wrongKey.status()}`).toContain(wrongKey.status());
    expect.soft(st2, 'item still there after reset with wrong key').toBe(200);

    // (4) S-RESET with the right key → item gone
    const ok = await request.post('/api/test/reset', { headers: { 'X-Test-Key': TEST_KEY } });
    expect.soft(ok.status(), 'reset with the right key').toBe(200);
    const st3 = await exists();
    const stillListed = (await apiItems(page)).some(i => String(i.id) === id0);
    note('after reset', { status: ok.status(), itemStatus: st3, stillListed });
    expect.soft(st3, 'item gone after reset').not.toBe(200);
    expect.soft(stillListed, 'item not in /api/results after reset').toBe(false);

    // (5) reviewer1 /results is empty
    const r = await loginInNewContext(browser, 'reviewer1');
    rv.context = r.context;
    await r.page.goto('/results');
    await expect(r.page.getByTestId('results-count')).toContainText('ทั้งหมด');
    await expect.soft(r.page.getByTestId('results-count')).toHaveAttribute('data-count', '0');

    // (6) paused: row stays QUEUED with no seq
    await setDispatcherPaused(request, true);
    const b1 = await submitAccepted(page, ['api check paused'], false);
    await page.goto('/results');
    const row1 = resultRow(page, b1, 1);
    await expect(row1).toBeVisible();
    await page.waitForTimeout(5_000);
    const paused = { status: await row1.getAttribute('data-status'), seq: await row1.getAttribute('data-seq') };
    note('paused row after 5 s', paused);
    expect.soft(paused.status, 'paused row status').toBe('QUEUED');
    expect.soft(paused.seq, 'paused row data-seq').toBe('');
    await highlight(row1);

    // (7) resume → OK with seq 1 (seq restarted by the reset)
    await setDispatcherPaused(request, false);
    await waitFinal(row1, 60_000);
    await expect.soft(row1).toHaveAttribute('data-status', 'OK');
    await expect.soft(row1).toHaveAttribute('data-seq', '1');
    note('resumed row', { status: await row1.getAttribute('data-status'), seq: await row1.getAttribute('data-seq') });
    await settle(page);
  } finally {
    await setDispatcherPaused(request, false);
    await closeAll(rv.context);
  }
});

test('TC-SCOPE-1 no automatic reply to customers and no calls to outside services', TAG, async ({ page, request }) => {
  await resetSystem(request);
  // (1) every request of the browser context, from the first page on
  const hosts = new Map<string, number>();
  const skipped: string[] = [];
  page.context().on('request', req => {
    const u = new URL(req.url());
    if (u.protocol === 'data:' || u.protocol === 'blob:') { skipped.push(u.protocol); return; }
    hosts.set(u.host, (hosts.get(u.host) ?? 0) + 1);
  });
  await login(page, 'staff1');
  // (2) submit · (3) open the detail page and wait for ALERT
  const batch = await submitAccepted(page, ['[[REFUND:90:60]] I want my money back'], false);
  await page.goto('/results');
  const row = resultRow(page, batch, 1);
  await expect(row).toBeVisible();
  const id = await row.getAttribute('data-id');
  await page.goto(`/results/${id}`);
  const detail = page.getByTestId('item-detail');
  await expect(detail).toHaveAttribute('data-status', 'ALERT', { timeout: 60_000 });
  await page.waitForTimeout(1_500);

  const base = new URL(page.url()).host;
  note('request hosts', Object.fromEntries(hosts));
  if (skipped.length) note('skipped (not network)', skipped.join(','));
  expect.soft([...hosts.keys()], 'every request goes to 127.0.0.1:3431').toEqual(['127.0.0.1:3431']);
  expect.soft(base).toBe('127.0.0.1:3431');
  const name = /send|ส่ง.*ลูกค้า|reply to customer/i;
  await expect.soft(detail.getByRole('button', { name }), 'no send-to-customer button').toHaveCount(0);
  await expect.soft(detail.getByRole('link', { name }), 'no send-to-customer link').toHaveCount(0);
  const draft = page.getByTestId('reply-draft');
  const kind = await draft.evaluate(el => ({ tag: el.tagName, editable: (el as HTMLElement).isContentEditable }));
  note('reply-draft element', kind);
  expect.soft(kind.tag, 'reply-draft is <pre>').toBe('PRE');
  expect.soft(kind.editable, 'reply-draft not editable').toBe(false);
  await expect.soft(page.getByText('คำตอบร่างให้เจ้าหน้าที่คัดลอกไปตอบเอง')).toBeVisible();
  await highlight(draft);
  await settle(page);
});

test('TC-BUG-1 BUG_MODE of this run · control case R1 74 → WARN', TAG, async ({ page }) => {
  // (1) app/.env.example (read only) has BUG_MODE=0
  const example = fs.readFileSync(path.join(APP_DIR, '.env.example'), 'utf8');
  const line = example.split(/\r?\n/).find(l => /^BUG_MODE=/.test(l)) ?? '';
  note('.env.example', line);
  expect.soft(line, '.env.example default').toBe('BUG_MODE=0');
  // (2) value the running web container uses = value of this run (normal 0 · D08 1)
  const actual = compose(['exec', '-T', 'web', 'printenv', 'BUG_MODE']).trim();
  note('BUG_MODE in web', { actual, expectedForThisRun: EXPECT_BUG_MODE });
  expect.soft(actual, 'BUG_MODE of the running web').toBe(EXPECT_BUG_MODE);

  // (3) control case through the web page (for the GIF)
  await login(page, 'staff1');
  const batch = await submitAccepted(page, ['[[REFUND:74:120]] refund please'], false);
  await page.goto('/results');
  const row = resultRow(page, batch, 1);
  const status = await waitFinal(row, 60_000);
  await highlight(row);
  note('control row', { status });
  await expect(page.getByTestId('build-stamp')).toBeVisible();
  expect.soft(status, 'control case [[REFUND:74:120]] → WARN').toBe('WARN');
  await settle(page);
});
