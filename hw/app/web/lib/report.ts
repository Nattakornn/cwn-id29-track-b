import { rate10, type FinalStatus } from "./rules";
export { rate10 };

const bangkok = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
});

export function bangkokDate(receivedAt: Date = new Date()): string {
  return bangkok.format(receivedAt);
}

export type StatusCounts = { ok: number; warn: number; alert: number; invalid: number; error: number };

// Counts use the current status grouped by the Bangkok date of received_at.
export function reportRow(date: string, unit: string, counts: StatusCounts) {
  const { ok, warn, alert, invalid, error } = counts;
  const rate = rate10(ok, warn, alert);
  return {
    date, unit, total: ok + warn + alert + invalid + error,
    ok, warn, alert, invalid, error,
    ok_rate: rate === null ? "NA" : (rate / 10).toFixed(1),
    color: rate !== null && rate < 600 ? "red" : "none",
  };
}

export type ReportItem = {
  received_at: Date;
  unit_id: string;
  status: FinalStatus | "QUEUED" | "PROCESSING";
};

export function dailyReport(date: string, units: readonly string[], items: Iterable<ReportItem>) {
  const counts = new Map<string, StatusCounts>();
  for (const unit of units) counts.set(unit, { ok: 0, warn: 0, alert: 0, invalid: 0, error: 0 });
  for (const item of items) {
    const row = counts.get(item.unit_id);
    if (!row || item.status === "QUEUED" || item.status === "PROCESSING") continue;
    if (bangkokDate(item.received_at) === date) row[item.status.toLowerCase() as keyof StatusCounts]++;
  }
  return Array.from(counts, ([unit, row]) => reportRow(date, unit, row));
}

const CSV_COLUMNS = ["date", "unit", "total", "ok", "warn", "alert", "invalid", "error", "ok_rate"] as const;

export function reportCsv(rows: readonly ReturnType<typeof reportRow>[]): string {
  const lines = rows.map(row => CSV_COLUMNS.map(key => {
    const value = String(row[key]);
    return /[",\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
  }).join(","));
  return [CSV_COLUMNS.join(","), ...lines, ""].join("\r\n");
}
