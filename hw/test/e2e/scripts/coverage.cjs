#!/usr/bin/env node
/**
 * Coverage check (D06): TC ids in test/TEST-PLAN.md vs Playwright test names, 1:1.
 * Plan ids: the counting rule of TEST-PLAN.md (line "ตรวจนับ"):
 *   grep -oE "^(\| |#### |### 3.2 )TC-[A-Z0-9-]+" test/TEST-PLAN.md | sort -u
 * Test ids: first token of each title from `npx playwright test --list --reporter=json`.
 * Usage: node scripts/coverage.cjs [out-file]   (default ../evidence/run/coverage.txt)
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const e2e = path.resolve(__dirname, '..');
const planFile = path.resolve(e2e, '../TEST-PLAN.md');
const out = path.resolve(e2e, process.argv[2] ?? '../evidence/run/coverage.txt');

const planIds = [...new Set(
  fs.readFileSync(planFile, 'utf8').split('\n')
    .map(l => l.match(/^(?:\| |#### |### 3\.2 )(TC-[A-Z0-9-]+)/)?.[1])
    .filter(Boolean),
)].sort();

const listJson = execFileSync('npx', ['playwright', 'test', '--list', '--reporter=json'], {
  cwd: e2e, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
});
const report = JSON.parse(listJson.slice(listJson.indexOf('{')));
const tests = [];
(function walk(suite, file) {
  for (const spec of suite.specs ?? []) tests.push({ file: spec.file ?? file, title: spec.title });
  for (const s of suite.suites ?? []) walk(s, s.file ?? file);
})({ suites: report.suites });

const byId = new Map();
for (const t of tests) {
  const id = t.title.match(/^(TC-[A-Z0-9]+-\d+)\b/)?.[1] ?? '(no TC id)';
  if (!byId.has(id)) byId.set(id, []);
  byId.get(id).push(t);
}
const testIds = [...byId.keys()].sort();
const missing = planIds.filter(id => !byId.has(id));
const extra = testIds.filter(id => !planIds.includes(id));
const dup = testIds.filter(id => byId.get(id).length > 1);
const ok = missing.length === 0 && extra.length === 0 && dup.length === 0 && tests.length === planIds.length;

const lines = [
  `# Coverage · TEST-PLAN.md ↔ Playwright tests (1 test per TC id)`,
  `generated: ${new Date().toISOString()} by test/e2e/scripts/coverage.cjs`,
  `plan rule: grep -oE "^(\\| |#### |### 3.2 )TC-[A-Z0-9-]+" test/TEST-PLAN.md | sort -u`,
  `tests: npx playwright test --list (test/e2e/tests/*.spec.ts)`,
  ``,
  `TC ids in TEST-PLAN.md : ${planIds.length}`,
  `tests in the suite     : ${tests.length}`,
  `distinct TC ids (tests): ${testIds.length}`,
  `missing (plan, no test): ${missing.length}${missing.length ? ' · ' + missing.join(' ') : ''}`,
  `extra (test, not plan) : ${extra.length}${extra.length ? ' · ' + extra.join(' ') : ''}`,
  `duplicated ids         : ${dup.length}${dup.length ? ' · ' + dup.join(' ') : ''}`,
  `RESULT                 : ${ok ? 'MATCH 1:1' : 'MISMATCH'}`,
  ``,
  `| TC id | in plan | spec file | test title |`,
  `|---|---|---|---|`,
  ...planIds.concat(extra).map(id => {
    const ts = byId.get(id) ?? [];
    if (!ts.length) return `| ${id} | yes | — | (missing) |`;
    return ts.map(t => `| ${id} | ${planIds.includes(id) ? 'yes' : 'no'} | ${t.file} | ${t.title.replace(/\|/g, '\\|')} |`).join('\n');
  }),
  ``,
];
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, lines.join('\n'));
console.log(lines.slice(5, 12).join('\n'));
process.exit(ok ? 0 : 1);
