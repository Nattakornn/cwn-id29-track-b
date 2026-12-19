// Run against an isolated mock stack. This resets the mock queue.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const cases = require("./cases.json");
const baseURL = "http://localhost:3430";
const headers = { "X-Test-Key": "hw-test-key" };

async function run(browser) {
  const pages = {};
  for (const [name, home] of Object.entries({
    staff1: "/submit", staff2: "/submit", reviewer1: "/results", admin1: "/telemetry"
  })) {
    const page = pages[name] = await browser.newPage({ baseURL });
    page.setDefaultTimeout(12000);
    await page.goto("/login");
    assert.equal(await page.getByTestId("build-stamp").getAttribute("data-ai-mode"), "mock");
    await page.getByTestId("login-username").fill(name);
    await page.getByTestId("login-password").fill("Hw-test-pass");
    await page.getByTestId("login-submit").click();
    await page.waitForURL(baseURL + home);
    console.log(name, home);
  }
  const { staff1: page, staff2, reviewer1, admin1 } = pages;
  const control = async (action, data) => {
    const response = await page.request.post("/api/test/" + action, { headers, data });
    assert.equal(response.status(), 200);
  };
  await control("reset");
  await page.getByTestId("submit-text").fill(cases.map(c => c[1]).join("\n"));
  await page.getByTestId("submit-send").click();
  await page.getByTestId("submit-ok").waitFor();
  await page.goto("/results");
  await page.waitForFunction(() => {
    const rows = [...document.querySelectorAll('[data-testid="result-row"]')];
    return rows.length === 19 && rows.every(r => !["PROCESSING", "QUEUED"].includes(r.dataset.status));
  });
  for (const [i, [name, , expected]] of cases.entries()) {
    const row = page.locator('[data-testid="result-row"][data-item="' + (i + 1) + '"]');
    assert.equal(await row.getAttribute("data-status"), expected, name);
    console.log(name, expected);
  }
  await staff2.goto("/results");
  await staff2.getByText("ยังไม่มีรายการ").waitFor();
  assert.equal(await staff2.locator('[data-unit="U1"]').count(), 0);
  await reviewer1.getByTestId("override-open").first().waitFor();
  await admin1.getByTestId("upstream-row").first().waitFor();
  assert.doesNotMatch(await admin1.locator("body").innerText(), /where is it|refund please/);
  for (const [user, path] of [[admin1, "/submit"], [admin1, "/results"], [page, "/telemetry"]]) {
    await user.goto(path);
    assert.equal(new URL(user.url()).pathname, "/login");
  }
  console.log("G12 page roles OK");
  await control("dispatcher", { paused: true });
  const response = await page.request.post("/api/submit", { data: { lines: "[[ORDER:90:120]] where is it" } });
  assert.equal(response.status(), 201);
  const { items: [{ id }] } = await response.json();
  await page.goto("/results/" + id);
  const draft = page.getByTestId("reply-draft");
  await page.locator('[data-testid="reply-draft"][data-status="QUEUED"]').waitFor();
  await draft.evaluate(el => {
    window.growth = [];
    new MutationObserver(() => {
      const n = el.textContent.length;
      if (el.dataset.status === "PROCESSING" && n > (window.growth.at(-1) || 0)) window.growth.push(n);
    }).observe(el, { childList: true, characterData: true, subtree: true });
  });
  await control("dispatcher", { paused: false });
  await page.locator('[data-testid="reply-draft"][data-status="OK"]').waitFor();
  const growth = await page.evaluate(() => window.growth);
  const ttft = Number(await draft.getAttribute("data-ttft-ms"));
  console.log("TC-SSE-1", { growth, ttft });
  assert.ok(growth.length >= 3 && Number.isInteger(ttft) && ttft > 0);
  assert.equal((await draft.textContent()).length, 120);
  await page.reload();
  await page.locator('[data-testid="reply-draft"][data-length="120"]').waitFor();
  assert.equal(Number(await draft.getAttribute("data-ttft-ms")), ttft);

  await control("reset");
  await page.goto("/submit");
  const batch = Array.from({ length: 30 }, (_, i) => "order question " + String(i + 1).padStart(2, "0"));
  await page.getByTestId("submit-text").fill(batch.join("\n"));
  const start = performance.now();
  await page.getByTestId("submit-send").click();
  await page.getByTestId("submit-ok").waitFor();
  await page.goto("/results");
  await page.waitForFunction(() =>
    document.querySelectorAll('[data-testid="result-row"][data-status="OK"]').length === 30,
    undefined, { timeout: 60000 });
  const elapsed = Math.ceil(performance.now() - start);
  assert.ok(elapsed < 60000);
  await admin1.goto("/telemetry");
  const upstreams = admin1.getByTestId("upstream-row");
  await upstreams.nth(1).waitFor();
  const counts = await upstreams.evaluateAll(rows => rows.map(r => Number(r.dataset.count)));
  assert.ok(counts.length === 2 && counts.every(n => n > 0) && counts[0] + counts[1] === 30);
  assert.doesNotMatch(await admin1.locator("body").innerText(), /order question/);
  console.log("DOM 30/30 OK", elapsed, "ms, upstream counts", counts);

  await reviewer1.goto("/report");
  const unit = reviewer1.locator('[data-testid="report-row"][data-unit="U1"]');
  await unit.waitFor();
  const row = await unit.evaluate(el => ({ ...el.dataset }));
  assert.deepEqual([row.total, row.okRate, row.alert], ["30", "100.0", "none"]);
  const csv = await reviewer1.request.get(await reviewer1.getByTestId("report-export-csv").getAttribute("href"));
  const values = [row.date, row.unit, row.total, row.nOk, row.nWarn, row.nAlert, row.nInvalid, row.nError, row.okRate];
  assert.ok((await csv.text()).split(/\r?\n/).includes(values.join(",")));
  console.log("G11 DOM and CSV agree", values.join(","));
}

(async () => {
  const browser = await chromium.launch();
  try { await run(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
