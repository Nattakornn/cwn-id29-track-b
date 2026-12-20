/**
 * Test messages from docs/TEST-DATA.md (§2 R1–R4/G7/SSE · §3 G1–G12 · §4 LB/FO)
 * with the expected results of TEST-PLAN.md §3.1. One line = one message.
 */

export type RuleExpect = {
  status: 'OK' | 'WARN' | 'ALERT' | 'INVALID' | 'ERROR';
  category?: string;
  conf?: number;
  intent?: string;
  /** Expected reply-draft[data-length] on /results/<id> (TC-R3-*). */
  replyLength?: number;
  /** Exact text of result-message (TC-R4-5: stored as sent · DESIGN.md items.message). */
  message?: string;
  /** msg_len from /api/results (L after trim · R4 · BR-G2). */
  msgLen?: number;
};

export type RuleCase = {
  id: string;
  /** true = in the 18 minimum test cases of problem.md §9. */
  minimum: boolean;
  rule: string;
  title: string;
  /** The single line typed into submit-text, raw (spaces kept). */
  text: string;
  expect: RuleExpect;
};

/** Group 1 · ST-RULE cases (TEST-PLAN.md §3.1 · TEST-DATA.md §2), in plan order. */
export const RULE_CASES: RuleCase[] = [
  { id: 'TC-R1-1', minimum: true, rule: 'BR-R1', title: 'R1 money conf 74 below 75 → WARN',
    text: '[[REFUND:74:120]] refund please', expect: { status: 'WARN', category: 'REFUND', conf: 74 } },
  { id: 'TC-R1-2', minimum: true, rule: 'BR-R1', title: 'R1 money conf 75 at line → ALERT',
    text: '[[REFUND:75:120]] refund please', expect: { status: 'ALERT', conf: 75 } },
  { id: 'TC-R1-3', minimum: true, rule: 'BR-R1', title: 'R1 money conf 76 above line → ALERT',
    text: '[[REFUND:76:120]] refund please', expect: { status: 'ALERT', conf: 76 } },
  { id: 'TC-R1-4', minimum: true, rule: 'BR-R1', title: 'R1 money category CANCEL 75 → ALERT',
    text: '[[CANCEL:75:120]] cancellation fee',
    expect: { status: 'ALERT', category: 'CANCEL', intent: 'check_cancellation_fee' } },
  { id: 'TC-R1-5', minimum: true, rule: 'BR-R1', title: 'R1 money category PAYMENT 75 → ALERT',
    text: '[[PAYMENT:75:120]] card declined',
    expect: { status: 'ALERT', category: 'PAYMENT', intent: 'check_payment_methods' } },
  { id: 'TC-R2-1', minimum: true, rule: 'BR-R2', title: 'R2 other category conf 59 below 60 → WARN',
    text: '[[ORDER:59:120]] where is it', expect: { status: 'WARN', conf: 59 } },
  { id: 'TC-R2-2', minimum: true, rule: 'BR-R2', title: 'R2 other category conf 60 at line → OK',
    text: '[[ORDER:60:120]] where is it', expect: { status: 'OK', conf: 60 } },
  { id: 'TC-R2-3', minimum: true, rule: 'BR-R2', title: 'R2 other category conf 61 above line → OK',
    text: '[[ORDER:61:120]] where is it', expect: { status: 'OK', conf: 61 } },
  { id: 'TC-R3-1', minimum: true, rule: 'BR-R3', title: 'R3 reply draft 19 chars below 20 → WARN',
    text: '[[ORDER:90:19]] where is it', expect: { status: 'WARN', replyLength: 19 } },
  { id: 'TC-R3-2', minimum: true, rule: 'BR-R3', title: 'R3 reply draft 20 chars at line → OK',
    text: '[[ORDER:90:20]] where is it', expect: { status: 'OK', replyLength: 20 } },
  { id: 'TC-R3-3', minimum: true, rule: 'BR-R3', title: 'R3 reply draft 21 chars above line → OK',
    text: '[[ORDER:90:21]] where is it', expect: { status: 'OK', replyLength: 21 } },
  { id: 'TC-R4-1', minimum: true, rule: 'BR-R4', title: 'R4 message length 4 ("help") → INVALID',
    text: 'help', expect: { status: 'INVALID' } },
  { id: 'TC-R4-2', minimum: true, rule: 'BR-R4', title: 'R4 message length 5 ("helps") → OK',
    text: 'helps', expect: { status: 'OK', category: 'ORDER', conf: 90 } },
  { id: 'TC-R4-3', minimum: true, rule: 'BR-R4', title: 'R4 message length 6 ("help!!") → OK',
    text: 'help!!', expect: { status: 'OK' } },
  { id: 'TC-R4-4', minimum: true, rule: 'BR-R4', title: 'R4 category outside the list (BILLING) → INVALID',
    text: '[[BILLING:90:120]] refund please', expect: { status: 'INVALID', category: 'BILLING' } },
  { id: 'TC-R4-5', minimum: false, rule: 'BR-R4 · BR-G2', title: 'R4 length counted after trim ("   help   ") → INVALID',
    text: '   help   ', expect: { status: 'INVALID', message: '   help   ', msgLen: 4 } },
  { id: 'TC-PRI-1', minimum: true, rule: 'BR-G7', title: 'G7 R1 ALERT + R3 WARN → ALERT',
    text: '[[PAYMENT:90:10]] card declined', expect: { status: 'ALERT' } },
  { id: 'TC-PRI-2', minimum: true, rule: 'BR-G7', title: 'G7 R4 INVALID + R1 ALERT → INVALID',
    text: '[[REFUND:90:120]] hi', expect: { status: 'INVALID' } },
  { id: 'TC-PRI-3', minimum: false, rule: 'BR-G7', title: 'G7 R2 WARN + R3 WARN → WARN',
    text: '[[ORDER:59:10]] where is it', expect: { status: 'WARN' } },
];

/** TC-SSE-1 message: mock streams 'x' × 120 in 12 chunks of 10, 100 ms apart. */
export const SSE_TEXT = '[[ORDER:90:120]] where is it';
export const SSE_REPLY_LENGTH = 120;

// ---------- generators for group 2 (TEST-DATA.md §3–4) ----------

/** `${prefix} 01` … `${prefix} NN` (zero padded to `width`). */
export function numbered(prefix: string, count: number, start = 1, width = 2): string[] {
  return Array.from({ length: count }, (_, i) => `${prefix} ${String(start + i).padStart(width, '0')}`);
}

/** G1: 'order question 01' … 'order question NN'. */
export const orderQuestions = (n: number): string[] => numbered('order question', n);

/** G2: a string of exactly n code points (asserted, so 'ก' counts as 1). */
export function codePoints(ch: string, n: number): string {
  const s = ch.repeat(n);
  if ([...s].length !== n) throw new Error(`codePoints(${ch}, ${n}) built ${[...s].length} code points`);
  return s;
}

/** Mock-mode prefix `[[CAT:conf:len]] ` (not counted in L or in the 500 limit). */
export const prefixed = (category: string, conf: number, len: number, msg: string): string =>
  `[[${category}:${conf}:${len}]] ${msg}`;

/** Report messages of TEST-PLAN.md §4.7 (OK · WARN · INVALID · ERROR). */
export const reportMsg = {
  ok: (n: number) => `where is my order ${String(n).padStart(3, '0')}`,
  warn: (n: number) => `[[ORDER:59:120]] where is it ${String(n).padStart(3, '0')}`,
  invalid: () => 'help',
  error: (n: number) => `poison message ${String(n).padStart(3, '0')}`,
};

/** Split lines into batches of at most `size` (G1 limit 30). */
export function chunk<T>(items: T[], size = 30): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
