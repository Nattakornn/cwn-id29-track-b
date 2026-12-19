// Node 22. Run against a disposable local mock database only. Resets between cases.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const base = "http://127.0.0.1:3430/api/";
const cookies = new Map();
const [staff, other, reviewer, admin] = ["staff1", "staff2", "reviewer1", "admin1"];
async function request(path, user, data, status = 200) {
  const headers = { "Content-Type": "application/json" };
  if (cookies.has(user)) headers.cookie = cookies.get(user);
  if (user === "test") headers["X-Test-Key"] = "hw-test-key";
  const r = await fetch(base + path, {
    method: data === undefined ? "GET" : "POST", headers, body: JSON.stringify(data),
    redirect: "error", signal: AbortSignal.timeout(10000),
  });
  assert.equal(r.status, status, path + " HTTP " + r.status + " expected " + status);
  return r;
}
const json = async (...args) => (await request(...args)).json();
const reset = () => json("test/reset", "test", {});
const pause = paused => json("test/dispatcher", "test", { paused });
const results = async (user = reviewer) => (await json("results", user)).items;
const telemetry = () => json("telemetry", admin);
const series = (prefix, count, start = 1) =>
  Array.from({ length: count }, (_, i) => prefix + " " + String(start + i).padStart(2, "0"));
async function submit(lines, urgent = false, user = staff) {
  const { items } = await json("submit", user, { lines, urgent }, 201);
  assert.equal(items.length, Array.isArray(lines) ? lines.length : 1);
  return items.map(item => item.id);
}
async function finished(ids) {
  const start = performance.now();
  do {
    const rows = new Map((await results()).map(row => [row.id, row]));
    const ordered = ids.map(id => rows.get(id));
    if (ordered.every(r => r && r.finished_at)) return ordered;
    await sleep(100);
  } while (performance.now() - start < 60000);
  throw Error("Unfinished items after 60 seconds");
}

assert.deepEqual(await json("health"), { status: "ok" });
for (const username of [staff, other, reviewer, admin]) {
  const r = await request("auth/login", null, { username, password: "Hw-test-pass" });
  assert.equal((await r.json()).user.username, username);
  cookies.set(username, r.headers.get("set-cookie").split(";")[0]);
}
await json("auth/login", null, { username: staff, password: "incorrect" }, 403);
await json("test/reset", null, {}, 403);
console.log("Login x4, invalid password and test API guard OK");
await reset();

if (process.argv.includes("--bug-mode")) {
  const cases = JSON.parse(readFileSync(new URL("cases.json", import.meta.url), "utf8"));
  const items = await finished(await submit(cases.map(c => c[1])));
  const differences = cases.filter((c, i) => c[2] !== items[i].status).map(c => c[0]);
  assert.ok(differences.includes("TC-R1-2") && differences.includes("TC-R3-2"));
  await json("submit", staff, { lines: series("urgent", 5), urgent: true }, 400);
  console.log("V17 deviations", differences, "G3 urgent 5 rejected");
  process.exit(0);
}

if (process.argv.includes("--failover")) {
  const rows = await finished(await submit(series("fo", 20)));
  assert.ok(rows.every(row => row.status === "OK" && row.upstream.endsWith(":8001")));
  console.log("V16", rows.length, "OK", await telemetry());
  process.exit(0);
}

const start = performance.now();
const lb = await finished(await submit(series("lb", 30)));
const elapsed = Math.ceil(performance.now() - start);
assert.ok(elapsed < 60000 && lb.every(row => row.status === "OK"));
const { upstreams } = await telemetry();
assert.equal(upstreams.length, 2);
assert.ok(upstreams.every(u => u.count > 0));
const log = readFileSync(new URL("../logs/nginx_access.log", import.meta.url), "utf8")
  .trim().split("\n").map(line => line.split("|"));
for (const row of lb) {
  const matches = log.filter(line => line[0] === row.request_id);
  assert.equal(matches.length, 1);
  const [line] = matches;
  assert.equal(line[2], row.upstream);
  assert.deepEqual(line.slice(5), ["200", "POST", "/v1/chat/completions", "hw-29b-axq9g1"]);
}
for (const u of upstreams) assert.equal(u.count, lb.filter(row => row.upstream === u.upstream).length);
console.log("V15 30/30 OK", elapsed, "ms, log matches", upstreams);

await reset();
const order = "where is my order";
const warn = "[[ORDER:59:120]] where is it";
const lines = ["fail2 " + order, "poison message", order];
const retries = await finished(await submit(lines));
assert.deepEqual(retries.map(r => [r.status, r.attempts]), [["OK", 3], ["ERROR", 3], ["OK", 1]]);
assert.deepEqual([retries[2].category, retries[2].conf_pct, retries[2].reply_len], ["ORDER", 90, 120]);
console.log("G5", retries.map(r => [r.status, r.attempts]));

await reset();
for (const invalid of ["", series("order question", 31), [order, "a".repeat(501), order],
  [order, "", order], "   "]) {
  await json("submit", staff, { lines: invalid }, 400);
}
await json("submit", staff, { lines: series("urgent", 6), urgent: true }, 400);
assert.equal((await results()).length, 0);
const lengths = await submit(["a".repeat(499), "a".repeat(500), "[[ORDER:90:120]] " + "a".repeat(500), "ก".repeat(500)]);
const urgent = [...await submit(series("urgent", 4), true), ...await submit(series("urgent", 5), true)];
const checked = await finished([...lengths, ...urgent]);
assert.deepEqual(checked.slice(0, 4).map(r => r.msg_len), [499, 500, 500, 500]);
assert.ok(checked.slice(4).every(r => r.urgent));
assert.ok(checked.every(r => r.status === "OK"));
console.log("G1–G3 lengths, blank lines, atomic reject, urgent OK");

for (const mixed of [true, false]) {
  await reset();
  await pause(true);
  const ids = mixed ? await submit(series("normal", 10)) : [];
  ids.push(...await submit(series("urgent", 5), true), ...await submit(series("urgent", mixed ? 5 : 3, 6), true));
  assert.ok((await results()).every(r => r.seq === null));
  await pause(false);
  const rows = (await finished(ids)).sort((a, b) => a.seq - b.seq);
  const sequence = rows.map(r => r.urgent ? "U" : "N").join("");
  assert.equal(sequence, mixed ? "UUUUNUUUUNUUNNNNNNNN" : "UUUUUUUU");
  assert.ok(rows.every((r, i) => r.seq === i + 1));
  console.log("G4", sequence);
}

for (const [pending, extra, retry] of [[200, 1, 60], [180, 29, 120]]) {
  await reset();
  await pause(true);
  for (let i = 0; i < 6; i++) await submit(series("normal", 30));
  if (pending === 200) {
    await submit(series("normal", 19));
    assert.equal((await telemetry()).pending, 199);
    await submit(order);
  }
  const r = await request("submit", staff, { lines: series("normal", extra) }, 429);
  assert.equal(r.headers.get("retry-after"), String(retry));
  await submit(series("urgent", 5), true);
  assert.equal((await telemetry()).pending, pending);
  assert.equal((await results()).length, pending + 5);
  console.log("G6", pending, "+", extra, "HTTP 429, Retry-After", retry, "urgent 5 accepted");
}

async function report(unit, total, rate, color) {
  const { rows } = await json("report", reviewer);
  const row = rows.find(r => r.unit === unit);
  assert.deepEqual([row.total, row.ok_rate, row.color], [total, rate, color]);
  const csv = await (await request("report/csv", reviewer)).text();
  const columns = "date,unit,total,ok,warn,alert,invalid,error,ok_rate";
  assert.deepEqual(csv.trim().split(/\r?\n/), [columns, ...rows.map(r =>
    columns.split(",").map(key => r[key]).join(","))]);
  console.log("G9–G11", unit, total, rate, color, "CSV OK");
}

await reset();
const [u1] = await submit("help");
const u2 = await submit([order, order, warn, "help"], false, other);
await finished([u1, ...u2]);
await report("U1", 1, "NA", "none");
await report("U2", 4, "66.7", "none");
assert.ok((await results(other)).every(r => r.unit_id === "U2"));
for (const path of ["items/" + u1, "items/" + u1 + "/stream"]) await json(path, other, undefined, 403);
await json("results", admin, undefined, 403);
await json("telemetry", staff, undefined, 403);
await json("submit", admin, { lines: order }, 403);
assert.doesNotMatch(JSON.stringify(await telemetry()), /where is|help/);
const override = (user, reason, status, code) =>
  json("override", user, { item_id: u2[2], status, reason }, code);
for (const user of [staff, admin]) await override(user, "1234567890", "OK", 403);
await override(reviewer, "123456789", "OK", 400);
for (const [reason, status] of [["1234567890", "OK"], ["12345678901", "ALERT"], ["จัดหมวดผิดจริง", "OK"]]) {
  const { item } = await override(reviewer, reason, status, 200);
  assert.equal(item.original_status, "WARN");
  assert.equal(item.status, status);
}
console.log("G8 and G12 permissions, override, original_status OK");
await report("U2", 4, "100.0", "none");

// Use short mock drafts to test large report totals without seeding SQL.
const ok20 = "[[ORDER:90:20]] where is it";
const warn19 = "[[ORDER:90:19]] where is it";
for (const [ok, warnings, rate, color] of [[1, 15, "6.3", "red"], [3, 2, "60.0", "none"], [82, 55, "59.9", "red"]]) {
  await reset();
  const data = [...Array(ok).fill(ok20), ...Array(warnings).fill(warn19)];
  const ids = [];
  while (data.length) ids.push(...await submit(data.splice(0, 30)));
  await finished(ids);
  await report("U1", ids.length, rate, color);
}
await finished(await submit(ok20));
await report("U1", 138, "60.1", "none");
console.log("API smoke passed");
