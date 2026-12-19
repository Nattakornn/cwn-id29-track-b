export const CATEGORIES: readonly string[] = [
  "ACCOUNT", "ORDER", "REFUND", "CONTACT", "INVOICE", "PAYMENT",
  "FEEDBACK", "DELIVERY", "SHIPPING", "SUBSCRIPTION", "CANCEL",
];
const MONEY = new Set(["CANCEL", "REFUND", "PAYMENT"]);

const BUG = process.env.BUG_MODE?.trim() === "1" ? 1 : 0;
export const MONEY_ALERT_CONF = 75 + BUG;
export const MIN_REPLY_LEN = 20 + BUG;
export const MAX_URGENT = 5 - BUG;
export const MAX_ATTEMPTS = 3;
export const ATTEMPT_TIMEOUT_MS = 60_000;
export const MAX_PENDING = 200;
const MIN_MESSAGE_LEN = 5;
const MIN_CONF = 60;

export type Status = "INVALID" | "ALERT" | "WARN" | "OK";
export type FinalStatus = Status | "ERROR";
export type Evaluation = {
  L: number;
  category: string;
  conf_pct: number;
  reply_len: number;
};

// G7: a short reply cannot lower an alert, and R4 takes precedence over both.
export function evaluate(a: Evaluation): Status {
  if (a.L < MIN_MESSAGE_LEN || !CATEGORIES.includes(a.category)) return "INVALID";
  if (MONEY.has(a.category)) return a.conf_pct >= MONEY_ALERT_CONF ? "ALERT" : "WARN";
  if (a.conf_pct < MIN_CONF || a.reply_len < MIN_REPLY_LEN) return "WARN";
  return "OK";
}

export function trimmedLength(text: string): number {
  return Array.from(text.trim()).length;
}

const MOCK_PREFIX = /^\[\[[A-Z_]+:\d+:\d+\]\](?: |$)/;

export function messageLength(message: string, mode = process.env.AI_MODE ?? "mock"): number {
  return trimmedLength(mode === "mock" ? message.trimStart().replace(MOCK_PREFIX, "") : message);
}

// G4 applies to initial claims only. Retries keep their existing sequence.
export function preferUrgent(normalWaiting: boolean, consecutiveUrgent: number): boolean {
  return !normalWaiting || consecutiveUrgent < 4;
}

export function failureStatus(attempts: number): "QUEUED" | "ERROR" {
  return attempts < MAX_ATTEMPTS ? "QUEUED" : "ERROR";
}

// Count normal QUEUED and PROCESSING items under the submit transaction lock.
export function retryAfterSeconds(pending: number, count: number, urgent: boolean): number {
  const excess = pending + count - MAX_PENDING;
  return urgent || excess <= 0 ? 0 : Math.ceil(excess / 8) * 60;
}

export type BatchValidation =
  | { ok: true; items: { message: string; msg_len: number }[] }
  | { ok: false; status: 400; error: string }
  | { ok: false; status: 429; error: string; retryAfter: number };

export function validateBatch(
  text: string,
  urgent: boolean,
  pending: number,
  mode = process.env.AI_MODE ?? "mock",
): BatchValidation {
  const input = text.replace(/\r\n/g, "\n").replace(/\n$/, "");
  const lines = input === "" ? [] : input.split("\n");
  if (lines.length < 1 || lines.length > 30) {
    return { ok: false, status: 400, error: "กรุณาส่งครั้งละ 1–30 ข้อความ" };
  }
  const items = lines.map(message => ({ message, msg_len: messageLength(message, mode) }));
  if (items.some(item => item.msg_len < 1 || item.msg_len > 500)) {
    return { ok: false, status: 400, error: "แต่ละบรรทัดต้องมีข้อความ 1–500 ตัวอักษร" };
  }
  if (urgent && items.length > MAX_URGENT) {
    return { ok: false, status: 400, error: "กรุณาลดจำนวนข้อความในชุดด่วน" };
  }
  const retryAfter = retryAfterSeconds(pending, items.length, urgent);
  if (retryAfter) {
    return { ok: false, status: 429, retryAfter, error: `คิวเต็ม ลองใหม่ใน ${retryAfter} วินาที` };
  }
  return { ok: true, items };
}

export function validOverrideReason(reason: unknown): reason is string {
  return typeof reason === "string" && trimmedLength(reason) >= 10;
}

// G9: integral tenths of a percent, with ties rounded up.
export function rate10(ok: number, warn: number, alert: number): number | null {
  const den = ok + warn + alert;
  return den === 0 ? null : Math.floor((2000 * ok + den) / (2 * den));
}
