import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { canAccess, type Principal } from "../lib/access";
import { createAuth, mockAccounts } from "../lib/auth";
import { parseAnswer } from "../lib/parse";
import { dailyReport, reportCsv, reportRow, type ReportItem } from "../lib/report";
import {
  evaluate, failureStatus, messageLength, preferUrgent, validateBatch, validOverrideReason, type Status,
} from "../lib/rules";

const lines = (n: number) => Array.from({ length: n }, (_, i) => `order question ${i + 1}`).join("\n");

describe.each([0, 1])("BUG_MODE=%i", mode => {
  let rules: typeof import("../lib/rules");
  beforeAll(async () => {
    vi.stubEnv("BUG_MODE", String(mode));
    vi.stubEnv("AI_MODE", "mock");
    vi.resetModules();
    rules = await import("../lib/rules");
  });
  afterAll(() => vi.unstubAllEnvs());

  const cases: [string, string, number, number, string, Status][] = [
    ["TC-R1-1", "REFUND", 74, 120, "refund please", "WARN"],
    ["TC-R1-2", "REFUND", 75, 120, "refund please", mode ? "WARN" : "ALERT"],
    ["TC-R1-3", "REFUND", 76, 120, "refund please", "ALERT"],
    ["TC-R1-4", "CANCEL", 75, 120, "cancellation fee", mode ? "WARN" : "ALERT"],
    ["TC-R1-5", "PAYMENT", 75, 120, "card declined", mode ? "WARN" : "ALERT"],
    ["TC-R2-1", "ORDER", 59, 120, "where is it", "WARN"],
    ["TC-R2-2", "ORDER", 60, 120, "where is it", "OK"],
    ["TC-R2-3", "ORDER", 61, 120, "where is it", "OK"],
    ["TC-R3-1", "ORDER", 90, 19, "where is it", "WARN"],
    ["TC-R3-2", "ORDER", 90, 20, "where is it", mode ? "WARN" : "OK"],
    ["TC-R3-3", "ORDER", 90, 21, "where is it", "OK"],
    ["TC-R4-1", "ORDER", 90, 120, "help", "INVALID"],
    ["TC-R4-2", "ORDER", 90, 120, "helps", "OK"],
    ["TC-R4-3", "ORDER", 90, 120, "help!!", "OK"],
    ["TC-R4-4", "BILLING", 90, 120, "refund please", "INVALID"],
    ["TC-R4-5", "ORDER", 90, 120, "   help   ", "INVALID"],
    ["TC-PRI-1", "PAYMENT", 90, 10, "card declined", "ALERT"],
    ["TC-PRI-2", "REFUND", 90, 120, "hi", "INVALID"],
    ["TC-PRI-3", "ORDER", 59, 10, "where is it", "WARN"],
  ];
  for (const [name, category, conf, len, body, expected] of cases) {
    test(name, () => {
      const message = category === "ORDER" && conf === 90 && len === 120
        ? body : `[[${category}:${conf}:${len}]] ${body}`;
      const text = JSON.stringify({ category, intent: "test", reply: "x".repeat(len) });
      const parsed = parseAnswer(text, [{ token: category, logprob: Math.log((conf + 0.5) / 100) }]);
      if (!parsed) throw new Error("Expected a parsed completion");
      expect(parsed.answer.conf_pct).toEqual(conf);
      expect(rules.evaluate({ ...parsed.answer, L: messageLength(message, "mock") })).toEqual(expected);
    });
  }

  test.each(["ACCOUNT", "ORDER", "CONTACT", "INVOICE", "FEEDBACK", "DELIVERY", "SHIPPING", "SUBSCRIPTION"])(
    "R2 and R3 for %s", category => {
      const input = { category, L: 5, conf_pct: 60, reply_len: 21 };
      expect(rules.evaluate(input)).toBe("OK");
      expect(rules.evaluate({ ...input, conf_pct: 59 })).toBe("WARN");
      expect(rules.evaluate({ ...input, reply_len: 20 })).toBe(mode ? "WARN" : "OK");
    },
  );
  for (const [n, valid] of [[0, false], [1, true], [30, true], [31, false]] as const) {
    test(`G1 count ${n}`, () => {
      const result = rules.validateBatch(lines(n), false, 0);
      expect(result.ok ? result.items.length : false).toEqual(valid ? n : false);
    });
  }
  const messages: [string, string, boolean][] = [
    ["one", "a", true], ["499", "a".repeat(499), true], ["500", "a".repeat(500), true],
    ["501", "first\n" + "a".repeat(501) + "\nthird", false],
    ["Thai", "ก".repeat(500), true], ["code points", "🐱".repeat(500), true],
    ["prefix", "[[ORDER:90:120]] " + "a".repeat(500), true],
    ["prefix only", "[[ORDER:90:120]]   ", false],
    ["prefix over limit", "[[ORDER:90:120]] " + "a".repeat(501), false],
    ["empty line", "first\n\nthird", false], ["spaces", "   ", false],
    ["CRLF", "first\r\nsecond\r\n", true], ["two final breaks", "first\n\n", false],
  ];
  for (const [name, message, valid] of messages) {
    test(`G2 ${name}`, () => {
      expect(rules.validateBatch(message, false, 0, "mock").ok).toEqual(valid);
    });
  }
  test("G2 GPU counts the whole message", () => {
    expect(rules.validateBatch("[[ORDER:90:120]] " + "a".repeat(500), false, 0, "gpu").ok).toEqual(false);
  });
  for (const [n, valid] of [[4, true], [5, !mode], [6, false]] as const) {
    test(`G3 urgent ${n}`, () => {
      const result = rules.validateBatch(lines(n), true, 200);
      expect(result.ok).toBe(valid);
      if (!valid) expect(result).toMatchObject({ status: 400 });
    });
  }
});

test("G4 first claims with waiting normal items", () => {
  let streak = 0, urgent = 10, order = "";
  while (urgent) {
    if (preferUrgent(true, streak)) {
      order += "U";
      streak++;
      urgent--;
    } else {
      order += "N";
      streak = 0;
    }
  }
  expect(order).toEqual("UUUUNUUUUNUU");
  for (let i = 0; i < 8; i++) expect(preferUrgent(false, i)).toBe(true);
});
test.each([
  ["fail2 where is my order", [500, 500, 200], ["QUEUED", "QUEUED", "OK"]],
  ["poison message", [500, 500, 500, 200], ["QUEUED", "QUEUED", "ERROR"]],
  ["where is my order", [200], ["OK"]],
] as const)("G5 attempts for %s", (message, responses, expected) => {
  const statuses: (Status | "QUEUED" | "ERROR")[] = [];
  for (const response of responses) {
    const status = response === 200
      ? evaluate({ L: messageLength(message), category: "ORDER", conf_pct: 90, reply_len: 120 })
      : failureStatus(statuses.length + 1);
    statuses.push(status);
    if (status !== "QUEUED") break;
  }
  expect(statuses).toEqual(expected);
});
for (const [pending, n, seconds] of [[198, 1, 0], [199, 1, 0], [200, 1, 60], [180, 28, 60], [180, 29, 120]]) {
  test(`G6 total ${pending + n}`, () => {
    const result = validateBatch(lines(n), false, pending);
    if (seconds === 0) expect(result.ok).toBe(true);
    else expect(result).toMatchObject({ ok: false, status: 429, retryAfter: seconds });
  });
}
const reasons: [string, boolean][] = [
  [" 123456789 ", false], ["1234567890", true], ["12345678901", true],
  ["จัดหมวดผิดจริง", true], ["🐱".repeat(9), false], ["🐱".repeat(10), true],
];
for (const [reason, valid] of reasons) {
  test(`G8 ${reason}`, () => { expect(validOverrideReason(reason)).toEqual(valid); });
}
const rates: [number, number, number, string, string][] = [
  [2, 1, 0, "66.7", "none"], [1, 15, 0, "6.3", "red"], [0, 0, 0, "NA", "none"],
  [3, 0, 0, "100.0", "none"], [82, 55, 0, "59.9", "red"],
  [3, 2, 0, "60.0", "none"], [83, 55, 0, "60.1", "none"],
  [3, 0, 2, "60.0", "none"], [1199, 801, 0, "60.0", "none"],
];
for (const [ok, warn, alert, rate, color] of rates) {
  test(`G9/G10 ${ok} OK, ${warn} WARN, ${alert} ALERT yields ${rate}`, () => {
    const row = reportRow("2026-12-19", "U2", { ok, warn, alert, invalid: 1, error: 1 });
    expect([row.ok_rate, row.color]).toEqual([rate, color]);
  });
}
test("G9/G11 Bangkok midnight, overrides, pending items and CSV", () => {
  const received_at = new Date("2026-12-18T17:00:00Z");
  const items: ReportItem[] = (["OK", "OK", "WARN", "INVALID", "QUEUED", "PROCESSING"] as const)
    .map(status => ({ unit_id: "U2", received_at, status }));
  items.push({ unit_id: "U1", received_at: new Date(+received_at - 1), status: "ERROR" });
  const report = () => dailyReport("2026-12-19", ["U1", "U2"], items);
  expect(reportCsv(report())).toEqual([
    "date,unit,total,ok,warn,alert,invalid,error,ok_rate",
    "2026-12-19,U1,0,0,0,0,0,0,NA", "2026-12-19,U2,4,2,1,0,1,0,66.7", "",
  ].join("\r\n"));
  items[2].status = "OK";
  expect(report()[1].ok_rate).toEqual("100.0");
});
test("G12 actions by role and team", () => {
  const staff1 = { role: "staff", unit_id: "U1" } as const;
  expect(canAccess(staff1, "override")).toBe(false);
  expect(canAccess(staff1, "submit", "U2")).toBe(false);
  expect(canAccess(staff1, "results")).toBe(false);
  const permissions = (user: Principal | null) => [
    canAccess(user, "submit", "U2"), canAccess(user, "results", "U2"),
    canAccess(user, "results", "U1"), canAccess(user, "override"),
    canAccess(user, "report"), canAccess(user, "telemetry"),
  ];
  expect(permissions(null)).toEqual([false, false, false, false, false, false]);
  expect(permissions({ role: "staff", unit_id: "U2" })).toEqual([true, true, false, false, false, false]);
  expect(permissions({ role: "reviewer", unit_id: null })).toEqual([false, true, true, true, true, false]);
  expect(permissions({ role: "admin", unit_id: null })).toEqual([false, false, false, false, false, true]);
});

test("Session expires without exposing the password hash", async () => {
  const auth = createAuth(async username => ({
    id: 1, username, role: "staff", unit_id: "U1", password_hash: "fixture",
  }), async () => true);
  vi.useFakeTimers();
  try {
    const result = await auth.login("staff1", "fixture");
    if (!result) throw new Error("Expected a session");
    expect(result.user).not.toHaveProperty("password_hash");
    vi.setSystemTime(result.expires - 1);
    expect(auth.session(result.token)).toEqual(result.user);
    vi.setSystemTime(result.expires);
    expect(auth.session(result.token)).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
test("Login, logout and mock-only credentials", async () => {
  const previous = process.env.AI_MODE;
  try {
    process.env.AI_MODE = "mock";
    const fixtures = mockAccounts();
    expect(fixtures.map(row => row.username)).toEqual(["staff1", "staff2", "reviewer1", "admin1"]);
    const auth = createAuth(async username => {
      const id = fixtures.findIndex(a => a.username === username);
      return id < 0 ? null : { ...fixtures[id], id: id + 1, password_hash: "fixture" };
    }, async (password, hash) => hash === "fixture" && password === "Hw-test-pass");
    expect(await auth.login("staff1", "wrong")).toEqual(null);
    expect(await auth.login("unknown", "Hw-test-pass")).toEqual(null);
    for (const { username, password, role, unit_id } of fixtures) {
      const result = await auth.login(username, password);
      if (!result) throw new Error("Expected a session");
      expect(auth.session(result.token)).toEqual({ id: result.user.id, role, unit_id, username });
      auth.logout(result.token);
      expect(auth.session(result.token)).toEqual(null);
    }
    process.env.AI_MODE = "gpu";
    expect(mockAccounts()).toEqual([]);
    expect(await auth.login("staff1", "Hw-test-pass")).toEqual(null);
  } finally {
    if (previous === undefined) delete process.env.AI_MODE;
    else process.env.AI_MODE = previous;
  }
});
